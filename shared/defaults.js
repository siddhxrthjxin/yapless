(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  Yapless.DEFAULTS = {
    enabled: true,
    youtubeEnabled: true,
    html5Enabled: true,
    rememberSpeed: false,
    defaultSpeed: 1.0,
    lastSpeed: 1.0,
    speedStep: 0.25,
    minSpeed: 0.25,
    maxSpeed: 16.0,
    presets: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4],
    siteListMode: "blocklist",
    disabledSites: [],
    allowedSites: [],
    shortcuts: {
      increase: {
        key: "+",
        code: "Equal",
        shiftKey: true,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        alsoCodes: ["NumpadAdd"]
      },
      decrease: {
        key: "-",
        code: "Minus",
        shiftKey: false,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        alsoCodes: ["NumpadSubtract"]
      },
      reset: {
        key: "*",
        code: "Digit8",
        shiftKey: true,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        alsoCodes: ["NumpadMultiply"]
      }
    },
    shiftWheelEnabled: true,
    overlay: {
      mode: "always",
      position: "top-right",
      opacity: 0.9,
      bgOpacity: 0.78,
      size: "normal",
      rounded: true,
      displayDuration: 1200,
      showButtons: true,
      showSettingsIcon: true
    },
    theme: "dark"
  };

  Yapless.STATS_DEFAULTS = {
    timeSavedSeconds: 0,
    totalWatchedSeconds: 0
  };
})(globalThis);
