(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  const hostname = Yapless.utils.getHostname(typeof location !== "undefined" ? location.href : "");
  const isYouTube = Yapless.utils.isYouTubeHost(hostname);
  const isTopFrame = typeof window !== "undefined" ? window === window.top : true;
  const VALID_OVERLAY_MODES = new Set(["always", "hide-show", "simple", "none"]);

  let currentSettings = Yapless.DEFAULTS;
  let videoManager = null;
  let overlayManager = null;
  let keyboardController = null;
  let active = false;
  let lastVisibleOverlayMode = "always";
  let unsubStorage = null;

  function isEnabledForCurrentSite(settings) {
    if (!Yapless.utils.isSiteEnabled(hostname, settings)) {
      return false;
    }
    return isYouTube ? Boolean(settings.youtubeEnabled) : Boolean(settings.html5Enabled);
  }

  function startControllers(settings) {
    if (active) {
      return;
    }
    active = true;

    overlayManager = new Yapless.OverlayManager({
      settings,
      onDecrease: () => {
        if (videoManager) {
          videoManager.adjustSpeed(-currentSettings.speedStep);
          overlayManager.flash();
        }
      },
      onIncrease: () => {
        if (videoManager) {
          videoManager.adjustSpeed(currentSettings.speedStep);
          overlayManager.flash();
        }
      },
      onReset: () => {
        if (videoManager) {
          videoManager.resetSpeed();
          overlayManager.flash();
        }
      }
    });

    videoManager = new Yapless.VideoManager({
      settings,
      onActiveVideoChange: (video) => {
        if (overlayManager) {
          overlayManager.setActiveVideo(video);
        }
      },
      onSpeedChange: (speed) => {
        if (overlayManager) {
          overlayManager.setSpeed(speed, false);
        }
      }
    });

    keyboardController = new Yapless.KeyboardController({
      settings,
      hasActiveVideo: () => Boolean(videoManager && videoManager.getActiveVideo()),
      onIncrease: () => {
        if (videoManager) {
          videoManager.adjustSpeed(currentSettings.speedStep);
          if (overlayManager) overlayManager.flash();
        }
      },
      onDecrease: () => {
        if (videoManager) {
          videoManager.adjustSpeed(-currentSettings.speedStep);
          if (overlayManager) overlayManager.flash();
        }
      },
      onReset: () => {
        if (videoManager) {
          videoManager.resetSpeed();
          if (overlayManager) overlayManager.flash();
        }
      }
    });

    overlayManager.init();
    videoManager.init();
    keyboardController.init();
  }

  function stopControllers() {
    if (!active) {
      return;
    }
    active = false;

    if (keyboardController) {
      keyboardController.destroy();
      keyboardController = null;
    }
    if (videoManager) {
      videoManager.destroy();
      videoManager = null;
    }
    if (overlayManager) {
      overlayManager.destroy();
      overlayManager = null;
    }
  }

  function applySettings(newSettings) {
    currentSettings = newSettings || Yapless.DEFAULTS;
    if (currentSettings.overlay && currentSettings.overlay.mode && currentSettings.overlay.mode !== "none") {
      lastVisibleOverlayMode = currentSettings.overlay.mode;
    }

    const shouldRun = isEnabledForCurrentSite(currentSettings);
    if (shouldRun && !active) {
      startControllers(currentSettings);
    } else if (!shouldRun && active) {
      stopControllers();
    } else if (active) {
      if (videoManager) videoManager.updateSettings(currentSettings);
      if (overlayManager) overlayManager.updateSettings(currentSettings);
      if (keyboardController) keyboardController.updateSettings(currentSettings);
    }
  }

  function getStatusPayload() {
    const videos = videoManager ? videoManager.getVideos() : document.querySelectorAll("video");
    const activeVideo = videoManager ? videoManager.getActiveVideo() : null;
    const speed = videoManager ? videoManager.getCurrentSpeed() : currentSettings.defaultSpeed;

    return {
      ok: true,
      enabled: active,
      siteEnabled: Yapless.utils.isSiteEnabled(hostname, currentSettings),
      hostname,
      isYouTube,
      hasVideo: Boolean(activeVideo || (videos && videos.length > 0)),
      videoCount: videos ? videos.length : 0,
      speed,
      overlayMode: currentSettings.overlay ? currentSettings.overlay.mode : "always",
      settings: currentSettings
    };
  }

  function handleMessage(message, _sender, sendResponse) {
    if (!message || typeof message !== "object") {
      return false;
    }

    switch (message.type) {
      case "GET_STATUS": {
        const payload = getStatusPayload();
        // Let a subframe with a real video answer first; top frame answers only if it has one
        if (!payload.hasVideo) {
          return false;
        }
        sendResponse(payload);
        return false;
      }

      case "SET_SPEED": {
        if (!active || !videoManager || !videoManager.getActiveVideo()) {
          return false;
        }
        const speed = videoManager.setSpeed(message.speed);
        if (overlayManager) overlayManager.flash();
        sendResponse({ ok: true, speed, hasVideo: true });
        return false;
      }

      case "ADJUST_SPEED": {
        if (!active || !videoManager || !videoManager.getActiveVideo()) {
          return false;
        }
        const delta = Number.isFinite(Number(message.delta)) ? Number(message.delta) : currentSettings.speedStep;
        const speed = videoManager.adjustSpeed(delta);
        if (overlayManager) overlayManager.flash();
        sendResponse({ ok: true, speed, hasVideo: true });
        return false;
      }

      case "RESET_SPEED": {
        if (!active || !videoManager || !videoManager.getActiveVideo()) {
          return false;
        }
        const speed = videoManager.resetSpeed();
        if (overlayManager) overlayManager.flash();
        sendResponse({ ok: true, speed, hasVideo: true });
        return false;
      }

      case "TOGGLE_OVERLAY": {
        if (!isTopFrame) {
          return false;
        }
        const currentMode = currentSettings.overlay ? currentSettings.overlay.mode : "always";
        const requested = VALID_OVERLAY_MODES.has(message.mode) ? message.mode : null;
        const nextMode = requested || (currentMode === "none" ? lastVisibleOverlayMode || "always" : "none");
        Yapless.storage
          .saveSettings({ overlay: { mode: nextMode } })
          .then((updated) => {
            applySettings(updated);
            sendResponse({ ok: true, mode: nextMode });
          })
          .catch((err) => {
            sendResponse({ ok: false, error: err && err.message ? err.message : "Failed to toggle overlay" });
          });
        return true;
      }

      default:
        return false;
    }
  }

  async function bootstrap() {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleMessage);
    }

    unsubStorage = Yapless.storage.onChanged((payload) => {
      if (payload && payload.settings) {
        applySettings(payload.settings);
      }
    });

    try {
      const settings = await Yapless.storage.getSettings();
      applySettings(settings);
    } catch (_err) {
      applySettings(Yapless.DEFAULTS);
    }
  }

  bootstrap();
})(globalThis);
