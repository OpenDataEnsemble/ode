import Geolocation from '@react-native-community/geolocation';
import {
  ObservationGeolocation,
  GeolocationConfig,
  GeolocationPosition,
} from '../types/Geolocation';
import {
  ensureLocationPermission,
  hasLocationPermission,
} from './LocationPermissions';
import { RESULTS } from 'react-native-permissions';
import { appEvents } from '../webview/FormulusMessageHandlers';

/**
 * Geolocation for observations: one "session" per open form in FormplayerModal.
 *
 * - Clears any prior cache when a new form session starts (avoids reusing another
 *   form's coordinates when the user saves before a new pre-fetch completes).
 * - Refines the stored fix while the form is open: keeps the best horizontal
 *   accuracy seen, with a light watch (battery-conscious intervals / distance).
 * - Accepts a cached fix for up to CACHE_MAX_AGE_MS when saving (prefer stale vs none).
 * - Uses maximumAge 0 on one-shot reads so we do not cement an old fused-network fix.
 *
 */
export class GeolocationService {
  private static instance: GeolocationService;

  /** Used for one-shot reads; maximumAge 0 avoids reusing an OS-cached coarse fix. */
  private readonly freshConfig: GeolocationConfig = {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 0,
  };

  private cachedLocation: ObservationGeolocation | null = null;
  private cachedAt: number = 0;
  private static readonly CACHE_MAX_AGE_MS = 300_000; // 5 minutes

  private activeSessionCleanup: (() => void) | null = null;
  private permissionRequest: Promise<string> | null = null;
  private sessionStartedAt = 0;

  // The initial fix, the watch and a quick save can all start together.
  private locationPermission(): Promise<string> {
    if (!this.permissionRequest) {
      this.permissionRequest = ensureLocationPermission().finally(() => {
        this.permissionRequest = null;
      });
    }
    return this.permissionRequest;
  }

  /** Custom-app watch (map tab) — separate from formplayer observation session. */
  private appWatchFieldId: string | null = null;
  private appWatchCleanup: (() => void) | null = null;

  private constructor() {}

  public static getInstance(): GeolocationService {
    if (!GeolocationService.instance) {
      GeolocationService.instance = new GeolocationService();
    }
    return GeolocationService.instance;
  }

  /**
   * Begin a form session: clear prior state, request an immediate fresh fix, and
   * watch for better accuracy while the form is open. Call the returned cleanup
   * (or `endObservationSession`) when the modal closes.
   */
  public beginObservationSession(): () => void {
    this.endObservationSession();
    this.clearCache();

    let cancelled = false;
    let watchId: number | null = null;

    const cleanup = () => {
      if (cancelled) return;
      cancelled = true;
      if (watchId !== null) {
        Geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (this.activeSessionCleanup === cleanup) {
        this.clearCache();
        this.activeSessionCleanup = null;
      }
    };

    this.activeSessionCleanup = cleanup;
    const startedAt = Date.now();
    this.sessionStartedAt = startedAt;

    const merge = (loc: ObservationGeolocation | null) => {
      if (
        !loc ||
        cancelled ||
        (loc.timestamp && this.fixTimeMs(loc) < startedAt)
      ) {
        return;
      }
      this.mergeBestCandidate(loc);
    };

    void this.getPositionOnce(this.freshConfig).then(merge);

    void (async () => {
      const status = await this.locationPermission();
      if (cancelled || status !== RESULTS.GRANTED) {
        return;
      }
      watchId = Geolocation.watchPosition(
        position => {
          merge(this.convertToObservationGeolocation(position));
        },
        error => {
          console.warn('Location watch error:', error);
        },
        {
          enableHighAccuracy: true,
          // Refine the initial fix even while the enumerator is stationary.
          distanceFilter: 0,
          interval: 5000,
          fastestInterval: 3000,
          maximumAge: 0,
        },
      );
    })().catch(() => console.warn('Observation location watch unavailable'));

    return cleanup;
  }

  public endObservationSession(): void {
    if (!this.activeSessionCleanup) {
      return;
    }
    this.activeSessionCleanup();
  }

  /**
   * Get current location for an observation (fresh one-shot; not from OS cache).
   */
  public async getCurrentLocationForObservation(): Promise<ObservationGeolocation | null> {
    return this.getPositionOnce(this.freshConfig);
  }

  public async getCurrentPosition(): Promise<ObservationGeolocation | null> {
    return this.getCurrentLocationForObservation();
  }

  /** Give a coarse fix one short chance to improve and keep the better reading.
   * A watch update may also arrive while a cold-start one-shot is waiting.
   */
  public async locationForSave(): Promise<ObservationGeolocation | null> {
    const session = this.activeSessionCleanup;
    const cached = this.getCachedLocation();
    if (cached && this.accuracyMeters(cached) <= 15) return cached;
    const fresh = cached
      ? await this.getPositionOnce({ ...this.freshConfig, timeout: 3000 })
      : await this.getCurrentLocationForObservation();
    if (session !== this.activeSessionCleanup) return null;
    if (!session) {
      if (!cached || !fresh) return fresh ?? this.getCachedLocation();
      return this.accuracyMeters(fresh) <= this.accuracyMeters(cached)
        ? fresh
        : this.getCachedLocation();
    }
    if (
      fresh &&
      (!fresh.timestamp || this.fixTimeMs(fresh) >= this.sessionStartedAt)
    ) {
      this.mergeBestCandidate(fresh);
    }
    return this.getCachedLocation();
  }

  /** Return cached best fix if within TTL, otherwise null. */
  public getCachedLocation(): ObservationGeolocation | null {
    if (
      this.cachedLocation &&
      Date.now() - this.cachedAt < GeolocationService.CACHE_MAX_AGE_MS
    ) {
      return this.cachedLocation;
    }
    return null;
  }

  public clearCache(): void {
    this.cachedLocation = null;
    this.cachedAt = 0;
  }

  private emitAppWatchUpdate(
    fieldId: string,
    location: ObservationGeolocation,
    owner?: symbol,
  ): void {
    appEvents.emit('locationWatchUpdate', {
      owner,
      fieldId,
      location: {
        type: 'location' as const,
        latitude: location.latitude || 0,
        longitude: location.longitude || 0,
        accuracy: location.accuracy,
        altitude: location.altitude,
        altitudeAccuracy: location.altitude_accuracy,
        timestamp: location.timestamp ?? new Date().toISOString(),
      },
    });
  }

  /** Start battery-conscious watch for custom apps; returns cleanup. */
  public startAppLocationWatch(fieldId: string, owner?: symbol): () => void {
    this.stopAppLocationWatch();
    this.appWatchFieldId = fieldId;

    let cancelled = false;
    let watchId: number | null = null;

    const push = (loc: ObservationGeolocation | null) => {
      if (!loc || cancelled || this.appWatchFieldId !== fieldId) return;
      if (!this.activeSessionCleanup) this.mergeBestCandidate(loc);
      this.emitAppWatchUpdate(fieldId, loc, owner);
    };

    void this.getPositionOnce(this.freshConfig).then(push);

    void (async () => {
      const ok = await hasLocationPermission();
      if (cancelled || !ok) return;
      watchId = Geolocation.watchPosition(
        position => push(this.convertToObservationGeolocation(position)),
        error => console.warn('App location watch error:', error),
        { enableHighAccuracy: true, distanceFilter: 20 },
      );
    })();

    const cleanup = () => {
      if (cancelled) return;
      cancelled = true;
      if (watchId != null) {
        Geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (this.appWatchFieldId === fieldId) {
        this.appWatchFieldId = null;
      }
      if (this.appWatchCleanup === cleanup) {
        this.appWatchCleanup = null;
      }
    };

    this.appWatchCleanup = cleanup;
    return cleanup;
  }

  public stopAppLocationWatch(fieldId?: string): void {
    if (!this.appWatchCleanup) return;
    if (fieldId && this.appWatchFieldId !== fieldId) return;
    const run = this.appWatchCleanup;
    this.appWatchCleanup = null;
    this.appWatchFieldId = null;
    run();
  }

  private async getPositionOnce(
    config: GeolocationConfig,
  ): Promise<ObservationGeolocation | null> {
    try {
      const permissionStatus = await this.locationPermission();
      if (permissionStatus !== RESULTS.GRANTED) {
        console.warn('Location permission not granted:', permissionStatus);
        return null;
      }

      return await new Promise<ObservationGeolocation | null>(resolve => {
        Geolocation.getCurrentPosition(
          position => {
            const location = this.convertToObservationGeolocation(position);
            resolve(this.isUsableFix(location) ? location : null);
          },
          error => {
            console.warn('Failed to get location for observation:', error);
            resolve(null);
          },
          config,
        );
      });
    } catch (error) {
      console.error('Error getting location for observation:', error);
      return null;
    }
  }

  private mergeBestCandidate(incoming: ObservationGeolocation): void {
    if (!this.isUsableFix(incoming)) return;
    const prev = this.getCachedLocation();
    if (!prev) {
      this.cachedLocation = incoming;
      this.cachedAt = Date.now();
      return;
    }

    const incAcc = this.accuracyMeters(incoming);
    const prevAcc = this.accuracyMeters(prev);

    if (incAcc < prevAcc) {
      this.cachedLocation = incoming;
      this.cachedAt = Date.now();
      return;
    }

    if (incAcc === prevAcc) {
      const incT = this.fixTimeMs(incoming);
      const prevT = this.fixTimeMs(prev);
      if (incT > prevT) {
        this.cachedLocation = incoming;
        this.cachedAt = Date.now();
      }
    }
  }

  private isUsableFix(loc: ObservationGeolocation): boolean {
    const { latitude, longitude } = loc;
    return (
      latitude != null &&
      longitude != null &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180 &&
      (latitude !== 0 || longitude !== 0)
    );
  }

  private accuracyMeters(loc: ObservationGeolocation): number {
    const a = loc.accuracy;
    if (a == null || !Number.isFinite(a) || a <= 0) {
      return Number.POSITIVE_INFINITY;
    }
    return a;
  }

  private fixTimeMs(loc: ObservationGeolocation): number {
    if (loc.timestamp) {
      const t = Date.parse(loc.timestamp);
      if (!Number.isNaN(t)) {
        return t;
      }
    }
    return 0;
  }

  private convertToObservationGeolocation(
    position: GeolocationPosition,
  ): ObservationGeolocation {
    const ts =
      position.timestamp != null && Number.isFinite(position.timestamp)
        ? new Date(position.timestamp).toISOString()
        : undefined;
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      altitude: position.coords.altitude,
      altitude_accuracy: position.coords.altitudeAccuracy,
      timestamp: ts,
    };
  }

  public async isLocationAvailable(): Promise<boolean> {
    return await hasLocationPermission();
  }
}

export const geolocationService = GeolocationService.getInstance();
