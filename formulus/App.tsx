import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
} from '@react-navigation/native';
import { StatusBar, Alert, View, ActivityIndicator } from 'react-native';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';
import 'react-native-url-polyfill/auto';
import { FormplayerOpenings } from './src/services/FormplayerOpenings';
import { FormService } from './src/services/FormService';
import { runAttachmentLayoutMigrationV2 } from './src/services/attachmentStorage';
import { formOpeningTraces } from './src/diagnostics/FormOpeningTrace';
import { profileActivity } from './src/profiles/ProfileActivity';
import { SyncProvider } from './src/contexts/SyncContext';
import { AppThemeProvider, useAppTheme } from './src/contexts/AppThemeContext';
import { ConfirmModalProvider } from './src/contexts/ConfirmModalContext';
import {
  appEvents,
  Listener,
  resolveFormOperation,
} from './src/webview/FormulusMessageHandlers.ts';
import FormplayerModal, {
  FormplayerModalHandle,
} from './src/components/FormplayerModal';
import QRScannerModal from './src/components/QRScannerModal';
import SignatureCaptureModal from './src/components/SignatureCaptureModal';
import MainAppNavigator from './src/navigation/MainAppNavigator';
import { FormInitData } from './src/webview/FormulusInterfaceDefinition.ts';
import { initFormulusI18n, i18n } from './src/i18n';
import { DirtyExitGate } from './src/diagnostics/DirtyExitGate';
import type { LinkingOptions } from '@react-navigation/native';
import type { MainAppStackParamList } from './src/navigation/ProfileNavigationTypes';

const linking: LinkingOptions<MainAppStackParamList> = {
  prefixes: ['formulus://'],
  config: {
    screens: {
      MainApp: {
        screens: {
          Profiles: 'settings',
        },
      },
    },
  },
};

/**
 * Inner component that consumes the AppTheme context to build a dynamic
 * React Navigation theme matching the custom app's branding.
 */
function AppInner(): React.JSX.Element {
  const { themeColors, resolvedMode } = useAppTheme();
  const isDark = resolvedMode === 'dark';

  // Build the React Navigation theme dynamically from the custom app's colors.
  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: isDark,
      colors: {
        ...base.colors,
        primary: themeColors.primary,
        background: themeColors.background,
        card: themeColors.surface,
        text: themeColors.onBackground,
        border: themeColors.divider,
        notification: themeColors.error,
      },
    };
  }, [isDark, themeColors]);

  const [qrScannerVisible, setQrScannerVisible] = useState(false);
  const [qrScannerData, setQrScannerData] = useState<{
    fieldId: string;
    onResult: (result: unknown) => void;
  } | null>(null);

  const [signatureCaptureVisible, setSignatureCaptureVisible] = useState(false);
  const [signatureCaptureData, setSignatureCaptureData] = useState<{
    fieldId: string;
    onResult: (result: unknown) => void;
  } | null>(null);

  const qrOwner = React.useRef<typeof qrScannerData>(null);
  const signatureOwner = React.useRef<typeof signatureCaptureData>(null);

  type FormplayerStackEntry = {
    id: string;
    formType: string;
    params: Record<string, unknown> | null;
    observationId: string | null;
    savedData: Record<string, unknown> | null;
    subObservationMode?: boolean;
    skipFinalize?: boolean;
    skipDraftSelection?: boolean;
  };

  const [formplayerStack, setFormplayerStack] = useState<
    FormplayerStackEntry[]
  >([]);
  const formplayerModalRefs = React.useRef(
    new Map<string, FormplayerModalHandle | null>(),
  );

  useEffect(() => {
    profileActivity.setBlocker(
      'open-native-form',
      formplayerStack.length > 0 || qrScannerVisible || signatureCaptureVisible,
    );
    return () => profileActivity.setBlocker('open-native-form', false);
  }, [formplayerStack.length, qrScannerVisible, signatureCaptureVisible]);

  const [formplayerOpenings] = useState(
    () => new FormplayerOpenings(resolveFormOperation),
  );

  const closeFormplayerEntry = React.useCallback(
    (entryId: string) => {
      formplayerOpenings.close(entryId);
      formplayerModalRefs.current.delete(entryId);
      setFormplayerStack(current =>
        current.filter(entry => entry.id !== entryId),
      );
    },
    [formplayerOpenings],
  );

  useEffect(() => {
    FormService.getInstance();

    // Do not age-sweep draft media: browser drafts can still reference old files,
    // including in inactive profiles. Submission promotes them; profile deletion
    // removes the remainder. Reference-aware garbage collection is a future step.
    void runAttachmentLayoutMigrationV2().catch(() => undefined);

    const handleOpenQRScanner = (data: {
      fieldId: string;
      onResult: (result: unknown) => void;
    }) => {
      if (qrOwner.current) {
        data.onResult({
          fieldId: data.fieldId,
          status: 'error',
          message: 'QR scanner is already open',
        });
        return;
      }
      formplayerModalRefs.current.forEach(handle => {
        handle?.flushDraft();
      });
      qrOwner.current = data;
      setQrScannerData(data);
      setQrScannerVisible(true);
    };

    const handleOpenSignatureCapture = (data: {
      fieldId: string;
      onResult: (result: unknown) => void;
    }) => {
      if (signatureOwner.current) {
        data.onResult({
          fieldId: data.fieldId,
          status: 'error',
          message: 'Signature capture is already open',
        });
        return;
      }
      signatureOwner.current = data;
      setSignatureCaptureData(data);
      setSignatureCaptureVisible(true);
    };

    appEvents.addListener('openQRScanner', handleOpenQRScanner as Listener);
    appEvents.addListener(
      'openSignatureCapture',
      handleOpenSignatureCapture as Listener,
    );

    return () => {
      appEvents.removeListener(
        'openQRScanner',
        handleOpenQRScanner as Listener,
      );
      appEvents.removeListener(
        'openSignatureCapture',
        handleOpenSignatureCapture as Listener,
      );
    };
  }, []);

  useLayoutEffect(() => {
    const handleOpenFormplayer = (config: FormInitData) => {
      const { operationId, formType } = config;
      // All open requests originate in startFormplayerOperation.
      if (!operationId) return;

      const legacy = config as FormInitData & { returnOnly?: boolean };
      let entry: FormplayerStackEntry | undefined;
      void formplayerOpenings.open(operationId, formType, {
        loadSpecs: async () => (await FormService.getInstance()).getFormSpecs(),
        mount: () => {
          formOpeningTraces.mark(operationId, 'spec');
          const mountedEntry: FormplayerStackEntry = {
            id: operationId,
            formType,
            params: config.params || null,
            observationId: config.observationId || null,
            savedData: config.savedData || null,
            subObservationMode: Boolean(
              config.subObservationMode || legacy.returnOnly,
            ),
            skipFinalize: Boolean(config.skipFinalize),
            skipDraftSelection: Boolean(config.skipDraftSelection),
          };
          entry = mountedEntry;
          setFormplayerStack(current => [...current, mountedEntry]);
        },
        getInitializer: isLive => {
          const currentEntry = entry;
          const modal = formplayerModalRefs.current.get(operationId);
          if (!modal || !currentEntry) return undefined;
          return () =>
            modal.initializeForm(
              currentEntry.formType,
              currentEntry.params,
              currentEntry.observationId,
              currentEntry.savedData,
              currentEntry.subObservationMode,
              currentEntry.skipFinalize,
              currentEntry.skipDraftSelection,
              isLive,
            );
        },
        showFailure: (title, message) => {
          if (entry) closeFormplayerEntry(operationId);
          Alert.alert(title, message);
        },
      });
    };

    appEvents.addListener(
      'openFormplayerRequested',
      handleOpenFormplayer as Listener,
    );
    return () => {
      appEvents.removeListener(
        'openFormplayerRequested',
        handleOpenFormplayer as Listener,
      );
      formplayerOpenings.dispose();
    };
  }, [closeFormplayerEntry, formplayerOpenings]);

  return (
    <>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={themeColors.surface}
      />
      <DirtyExitGate />
      <NavigationContainer theme={navigationTheme} linking={linking}>
        <MainAppNavigator />
        {formplayerStack.map((entry, index) => (
          <FormplayerModal
            key={entry.id}
            ref={instance => {
              if (instance && formplayerOpenings.isLive(entry.id)) {
                formOpeningTraces.mark(entry.id, 'modal');
                formplayerModalRefs.current.set(entry.id, instance);
              } else {
                formplayerModalRefs.current.delete(entry.id);
              }
            }}
            operationId={entry.id}
            visible={true}
            isActive={index === formplayerStack.length - 1}
            onClose={() => {
              closeFormplayerEntry(entry.id);
            }}
          />
        ))}
      </NavigationContainer>

      <QRScannerModal
        visible={qrScannerVisible}
        onClose={() => {
          if (qrOwner.current !== qrScannerData) return;
          qrOwner.current = null;
          qrScannerData?.onResult({
            fieldId: qrScannerData.fieldId,
            status: 'cancelled',
            message: 'QR scan cancelled',
          });
          setQrScannerVisible(false);
          setQrScannerData(null);
        }}
        fieldId={qrScannerData?.fieldId}
        onResult={qrScannerData?.onResult}
      />

      <SignatureCaptureModal
        visible={signatureCaptureVisible}
        onClose={() => {
          if (signatureOwner.current !== signatureCaptureData) return;
          signatureOwner.current = null;
          setSignatureCaptureVisible(false);
          setSignatureCaptureData(null);
        }}
        fieldId={signatureCaptureData?.fieldId || ''}
        onSignatureCapture={(result: unknown) => {
          if (signatureOwner.current === signatureCaptureData) {
            signatureCaptureData?.onResult(result);
          }
        }}
      />
    </>
  );
}

/**
 * Root component.  Wraps everything in the AppThemeProvider so that the
 * custom app's brand colors are available to all native UI elements.
 */
function App(): React.JSX.Element {
  const [i18nReady, setI18nReady] = useState(false);

  useEffect(() => {
    void initFormulusI18n().then(() => setI18nReady(true));
  }, []);

  // initialMetrics seeds insets synchronously. Without it, iOS + RN 0.83
  // white-screens: Fabric mounts RNCSafeAreaProviderComponentView with its
  // final frame, UIKit never runs another layout pass on it, so the native
  // onInsetsChange event is never emitted and SafeAreaProvider renders null
  // forever (upstream: AppAndFlow/react-native-safe-area-context).
  if (!i18nReady) {
    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <View
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <I18nextProvider i18n={i18n}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SyncProvider>
          <AppThemeProvider>
            <ConfirmModalProvider>
              <AppInner />
            </ConfirmModalProvider>
          </AppThemeProvider>
        </SyncProvider>
      </SafeAreaProvider>
    </I18nextProvider>
  );
}

export default App;
