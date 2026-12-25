// Parser-blocking host setup. The preceding element is inert JSON, even in
// srcdoc frames whose inherited CSP disallows dynamically inserted scripts.
(function () {
  const config = document.currentScript.previousElementSibling;
  if (!config || config.id !== 'ode-desktop-config') {
    throw new Error('Missing Desktop configuration');
  }
  const { profileId, deletedProfileIds, devicePixelRatio, customApp } =
    JSON.parse(config.textContent);
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id);
  if (
    !validId(profileId) ||
    !Array.isArray(deletedProfileIds) ||
    !deletedProfileIds.every(validId) ||
    deletedProfileIds.includes(profileId)
  ) {
    throw new Error('Invalid Desktop profile');
  }
  window.__odeProfileId = profileId;
  window.__odeLegacyWebStorageProfileId = null;
  window.__odeDeletedProfileIds = deletedProfileIds;
  if (Number.isFinite(devicePixelRatio) && devicePixelRatio > 0) {
    try {
      Object.defineProperty(window, 'devicePixelRatio', {
        get: () => devicePixelRatio,
        configurable: true,
      });
    } catch {
      // Some WebViews expose only the native pixel ratio.
    }
  }
  if (customApp) {
    window.ReactNativeWebView = {
      postMessage(message) {
        if (window.parent && window.parent !== window) {
          const raw =
            typeof message === 'string' ? message : JSON.stringify(message);
          window.parent.postMessage(raw, '*');
        }
      },
    };
  }
})();
