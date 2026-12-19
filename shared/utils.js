(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  const VALID_SITE_LIST_MODES = new Set(["blocklist", "allowlist"]);
  const VALID_OVERLAY_MODES = new Set(["always", "hide-show", "simple", "none"]);
  const VALID_OVERLAY_POSITIONS = new Set([
    "top-left",
    "top-middle",
    "top-right",
    "bottom-left",
    "bottom-middle",
    "bottom-right"
  ]);
  const VALID_OVERLAY_SIZES = new Set(["compact", "normal"]);
  const VALID_THEMES = new Set(["dark", "light", "system"]);

  function roundSpeed(speed) {
    const num = Number(speed);
    if (!Number.isFinite(num)) {
      return 1.0;
    }
    return Math.round(num * 100) / 100;
  }

  function clampSpeed(speed, min, max) {
    const defaults = Yapless.DEFAULTS;
    const minVal = Number.isFinite(Number(min)) ? Number(min) : defaults.minSpeed;
    const maxVal = Number.isFinite(Number(max)) ? Number(max) : defaults.maxSpeed;
    const low = Math.min(minVal, maxVal);
    const high = Math.max(minVal, maxVal);
    const num = Number(speed);
    if (!Number.isFinite(num)) {
      return roundSpeed(Math.min(high, Math.max(low, defaults.defaultSpeed)));
    }
    return roundSpeed(Math.min(high, Math.max(low, num)));
  }

  function formatSpeed(speed, compact) {
    const rounded = roundSpeed(speed);
    if (compact) {
      return `${Number(rounded.toFixed(2))}×`;
    }
    return `${rounded.toFixed(2)}×`;
  }

  function formatDuration(seconds) {
    const num = Number(seconds);
    if (!Number.isFinite(num) || num <= 0) {
      return "0s";
    }
    const total = Math.floor(num);
    if (total < 60) {
      return `${total}s`;
    }
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m ${secs}s`;
  }

  function getHostname(url) {
    if (!url || typeof url !== "string") {
      return "";
    }
    try {
      const parsed = new URL(url);
      return (parsed.hostname || "").toLowerCase();
    } catch (_err) {
      return "";
    }
  }

  function isYouTubeHost(hostname) {
    if (!hostname || typeof hostname !== "string") {
      return false;
    }
    const host = hostname.toLowerCase().trim();
    return (
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtu.be" ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube-nocookie.com")
    );
  }

  function normalizeSiteEntry(entry) {
    if (typeof entry !== "string") {
      return "";
    }
    let clean = entry.trim().toLowerCase();
    if (!clean) {
      return "";
    }
    if (clean.includes("://")) {
      clean = getHostname(clean);
    } else {
      clean = clean.split("/")[0].split(":")[0];
    }
    return clean;
  }

  function hostMatchesList(hostname, list) {
    if (!hostname || !Array.isArray(list) || list.length === 0) {
      return false;
    }
    const host = hostname.toLowerCase().trim();
    for (let i = 0; i < list.length; i++) {
      const rule = normalizeSiteEntry(list[i]);
      if (!rule) {
        continue;
      }
      if (host === rule || host.endsWith("." + rule)) {
        return true;
      }
    }
    return false;
  }

  function isSiteEnabled(hostname, settings) {
    const cfg = settings || Yapless.DEFAULTS;
    if (!cfg.enabled) {
      return false;
    }
    const host = typeof hostname === "string" ? hostname.toLowerCase().trim() : "";
    if (cfg.siteListMode === "allowlist") {
      return hostMatchesList(host, cfg.allowedSites);
    }
    return !hostMatchesList(host, cfg.disabledSites);
  }

  function sanitizeSiteList(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const norm = normalizeSiteEntry(list[i]);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        out.push(norm);
      }
    }
    return out;
  }

  function sanitizePresets(presets, fallback) {
    if (!Array.isArray(presets)) {
      return fallback.slice();
    }
    const seen = new Set();
    const out = [];
    for (let i = 0; i < presets.length; i++) {
      const val = roundSpeed(presets[i]);
      if (Number.isFinite(val) && val > 0 && val <= 32 && !seen.has(val)) {
        seen.add(val);
        out.push(val);
      }
    }
    if (out.length === 0) {
      return fallback.slice();
    }
    out.sort((a, b) => a - b);
    return out;
  }

  function sanitizeShortcutBinding(rawBinding, fallbackBinding) {
    const src = rawBinding && typeof rawBinding === "object" ? rawBinding : {};
    const key = typeof src.key === "string" && src.key.length > 0 ? src.key : fallbackBinding.key;
    const code = typeof src.code === "string" && src.code.length > 0 ? src.code : fallbackBinding.code;
    const alsoCodes = Array.isArray(src.alsoCodes)
      ? src.alsoCodes.filter((c) => typeof c === "string" && c.length > 0)
      : Array.isArray(fallbackBinding.alsoCodes)
        ? fallbackBinding.alsoCodes.slice()
        : [];
    return {
      key,
      code,
      shiftKey: typeof src.shiftKey === "boolean" ? src.shiftKey : Boolean(fallbackBinding.shiftKey),
      altKey: typeof src.altKey === "boolean" ? src.altKey : Boolean(fallbackBinding.altKey),
      ctrlKey: typeof src.ctrlKey === "boolean" ? src.ctrlKey : Boolean(fallbackBinding.ctrlKey),
      metaKey: typeof src.metaKey === "boolean" ? src.metaKey : Boolean(fallbackBinding.metaKey),
      alsoCodes
    };
  }

  function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, num));
  }

  function validateSettings(raw) {
    const d = Yapless.DEFAULTS;
    const src = raw && typeof raw === "object" ? raw : {};

    const minSpeed = roundSpeed(clampNumber(src.minSpeed, 0.05, 4.0, d.minSpeed));
    const maxSpeed = roundSpeed(clampNumber(src.maxSpeed, minSpeed, 32.0, Math.max(minSpeed, d.maxSpeed)));
    const speedStep = roundSpeed(clampNumber(src.speedStep, 0.01, 4.0, d.speedStep));
    const defaultSpeed = clampSpeed(src.defaultSpeed !== undefined ? src.defaultSpeed : d.defaultSpeed, minSpeed, maxSpeed);
    const lastSpeed = clampSpeed(src.lastSpeed !== undefined ? src.lastSpeed : defaultSpeed, minSpeed, maxSpeed);

    const rawOverlay = src.overlay && typeof src.overlay === "object" ? src.overlay : {};
    const rawShortcuts = src.shortcuts && typeof src.shortcuts === "object" ? src.shortcuts : {};

    return {
      enabled: typeof src.enabled === "boolean" ? src.enabled : d.enabled,
      youtubeEnabled: typeof src.youtubeEnabled === "boolean" ? src.youtubeEnabled : d.youtubeEnabled,
      html5Enabled: typeof src.html5Enabled === "boolean" ? src.html5Enabled : d.html5Enabled,
      rememberSpeed: typeof src.rememberSpeed === "boolean" ? src.rememberSpeed : d.rememberSpeed,
      defaultSpeed,
      lastSpeed,
      speedStep,
      minSpeed,
      maxSpeed,
      presets: sanitizePresets(src.presets, d.presets),
      siteListMode: VALID_SITE_LIST_MODES.has(src.siteListMode) ? src.siteListMode : d.siteListMode,
      disabledSites: sanitizeSiteList(src.disabledSites),
      allowedSites: sanitizeSiteList(src.allowedSites),
      shortcuts: {
        increase: sanitizeShortcutBinding(rawShortcuts.increase, d.shortcuts.increase),
        decrease: sanitizeShortcutBinding(rawShortcuts.decrease, d.shortcuts.decrease),
        reset: sanitizeShortcutBinding(rawShortcuts.reset, d.shortcuts.reset)
      },
      shiftWheelEnabled: typeof src.shiftWheelEnabled === "boolean" ? src.shiftWheelEnabled : d.shiftWheelEnabled,
      overlay: {
        mode: VALID_OVERLAY_MODES.has(rawOverlay.mode) ? rawOverlay.mode : d.overlay.mode,
        position: VALID_OVERLAY_POSITIONS.has(rawOverlay.position) ? rawOverlay.position : d.overlay.position,
        opacity: Math.round(clampNumber(rawOverlay.opacity, 0.1, 1.0, d.overlay.opacity) * 100) / 100,
        bgOpacity: Math.round(clampNumber(rawOverlay.bgOpacity, 0.0, 1.0, d.overlay.bgOpacity) * 100) / 100,
        size: VALID_OVERLAY_SIZES.has(rawOverlay.size) ? rawOverlay.size : d.overlay.size,
        rounded: typeof rawOverlay.rounded === "boolean" ? rawOverlay.rounded : d.overlay.rounded,
        displayDuration: Math.round(clampNumber(rawOverlay.displayDuration, 100, 10000, d.overlay.displayDuration)),
        showButtons: typeof rawOverlay.showButtons === "boolean" ? rawOverlay.showButtons : d.overlay.showButtons,
        showSettingsIcon:
          typeof rawOverlay.showSettingsIcon === "boolean" ? rawOverlay.showSettingsIcon : d.overlay.showSettingsIcon
      },
      theme: VALID_THEMES.has(src.theme) ? src.theme : d.theme
    };
  }

  Yapless.utils = {
    roundSpeed,
    clampSpeed,
    formatSpeed,
    formatDuration,
    getHostname,
    isYouTubeHost,
    normalizeSiteEntry,
    isSiteEnabled,
    validateSettings
  };
})(globalThis);
