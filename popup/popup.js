(function () {
  "use strict";

  const { utils, storage } = globalThis.Yapless;

  const state = {
    settings: null,
    tabId: null,
    hostname: "",
    isRestrictedPage: false,
    hasVideo: false,
    videoCount: 0,
    currentSpeed: 1.0,
    previousOverlayMode: "always"
  };

  const els = {
    globalToggle: document.getElementById("global-toggle"),
    videoDot: document.getElementById("video-dot"),
    videoStatusText: document.getElementById("video-status-text"),
    siteHostname: document.getElementById("site-hostname"),
    siteBadge: document.getElementById("site-badge"),
    speedValue: document.getElementById("speed-value"),
    speedRangeHint: document.getElementById("speed-range-hint"),
    btnDecrease: document.getElementById("btn-decrease"),
    btnIncrease: document.getElementById("btn-increase"),
    btnReset: document.getElementById("btn-reset"),
    presetsGrid: document.getElementById("presets-grid"),
    btnToggleSite: document.getElementById("btn-toggle-site"),
    btnToggleSiteLabel: document.getElementById("btn-toggle-site-label"),
    btnToggleOverlay: document.getElementById("btn-toggle-overlay"),
    btnToggleOverlayLabel: document.getElementById("btn-toggle-overlay-label"),
    btnOpenOptions: document.getElementById("btn-open-options")
  };

  function resolveTheme(theme) {
    if (theme === "system") {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark";
    }
    return theme === "light" ? "light" : "dark";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", resolveTheme(theme));
  }

  function isRestrictedUrl(url) {
    if (!url || typeof url !== "string") {
      return true;
    }
    return (
      url.startsWith("chrome://") ||
      url.startsWith("chrome-extension://") ||
      url.startsWith("edge://") ||
      url.startsWith("about:") ||
      url.startsWith("view-source:") ||
      url.startsWith("https://chrome.google.com/webstore") ||
      url.startsWith("https://chromewebstore.google.com")
    );
  }

  function queryActiveTab() {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.query) {
        resolve(null);
        return;
      }
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(Array.isArray(tabs) && tabs.length > 0 ? tabs[0] : null);
      });
    });
  }

  function sendTabMessage(tabId, message) {
    return new Promise((resolve) => {
      if (
        tabId === null ||
        tabId === undefined ||
        typeof chrome === "undefined" ||
        !chrome.tabs ||
        !chrome.tabs.sendMessage
      ) {
        resolve(null);
        return;
      }
      try {
        chrome.tabs.sendMessage(tabId, message, (response) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response || null);
        });
      } catch (_err) {
        resolve(null);
      }
    });
  }

  function renderPresets() {
    const { presets } = state.settings;
    const activeRounded = utils.roundSpeed(state.currentSpeed);
    const controlsDisabled = !state.settings.enabled || !state.hasVideo;

    els.presetsGrid.innerHTML = "";
    presets.forEach((preset) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-btn";
      if (utils.roundSpeed(preset) === activeRounded && state.hasVideo) {
        btn.classList.add("active");
      }
      btn.disabled = controlsDisabled;
      btn.textContent = utils.formatSpeed(preset, true);
      btn.dataset.speed = String(preset);
      btn.addEventListener("click", () => handleSetSpeed(preset));
      els.presetsGrid.appendChild(btn);
    });
  }

  function renderStatus() {
    const { settings, hostname, isRestrictedPage, hasVideo, videoCount } = state;
    const siteEnabled = hostname ? utils.isSiteEnabled(hostname, settings) : settings.enabled;

    els.globalToggle.checked = Boolean(settings.enabled);
    els.siteHostname.textContent = hostname || (isRestrictedPage ? "Browser page" : "Unknown");
    els.siteHostname.title = hostname || "";

    if (!settings.enabled) {
      els.videoDot.dataset.state = "disabled";
      els.videoStatusText.textContent = "Extension paused";
      els.siteBadge.dataset.state = "disabled";
      els.siteBadge.textContent = "Paused";
    } else if (isRestrictedPage || !hostname) {
      els.videoDot.dataset.state = "idle";
      els.videoStatusText.textContent = "No video on this page";
      els.siteBadge.dataset.state = "neutral";
      els.siteBadge.textContent = "Restricted";
    } else if (!siteEnabled) {
      els.videoDot.dataset.state = "disabled";
      els.videoStatusText.textContent = "Disabled on this site";
      els.siteBadge.dataset.state = "disabled";
      els.siteBadge.textContent = "Blocked";
    } else if (hasVideo) {
      els.videoDot.dataset.state = "active";
      els.videoStatusText.textContent =
        videoCount > 1 ? `${videoCount} videos detected` : "Video detected";
      els.siteBadge.dataset.state = "enabled";
      els.siteBadge.textContent = "Active";
    } else {
      els.videoDot.dataset.state = "idle";
      els.videoStatusText.textContent = "No video detected";
      els.siteBadge.dataset.state = "enabled";
      els.siteBadge.textContent = "Ready";
    }

    // Site toggle button
    const canToggleSite = Boolean(hostname) && !isRestrictedPage;
    els.btnToggleSite.disabled = !canToggleSite;
    if (!canToggleSite) {
      els.btnToggleSiteLabel.textContent = "Site unavailable";
    } else if (siteEnabled) {
      els.btnToggleSiteLabel.textContent = "Disable on site";
    } else {
      els.btnToggleSiteLabel.textContent = "Enable on site";
    }

    // Overlay toggle button
    const overlayVisible = settings.overlay.mode !== "none";
    els.btnToggleOverlay.classList.toggle("is-active", overlayVisible);
    els.btnToggleOverlayLabel.textContent = overlayVisible ? "Hide overlay" : "Show overlay";
  }

  function renderSpeed() {
    const { settings, hasVideo } = state;
    const speedToShow = hasVideo
      ? state.currentSpeed
      : settings.rememberSpeed
        ? settings.lastSpeed
        : settings.defaultSpeed;

    els.speedValue.textContent = utils.formatSpeed(speedToShow, false);
    els.speedRangeHint.textContent = `${utils.formatSpeed(settings.minSpeed, true)} – ${utils.formatSpeed(
      settings.maxSpeed,
      true
    )}`;

    const controlsDisabled = !settings.enabled || !hasVideo;
    els.btnDecrease.disabled = controlsDisabled;
    els.btnIncrease.disabled = controlsDisabled;
    els.btnReset.disabled = controlsDisabled;
  }

  function renderAll() {
    applyTheme(state.settings.theme);
    renderStatus();
    renderSpeed();
    renderPresets();
  }

  async function refreshTabStatus() {
    if (state.isRestrictedPage || state.tabId === null) {
      state.hasVideo = false;
      state.videoCount = 0;
      return;
    }
    const resp = await sendTabMessage(state.tabId, { type: "GET_STATUS" });
    if (resp && resp.hasVideo) {
      state.hasVideo = true;
      state.videoCount = Number(resp.videoCount) || 1;
      if (Number.isFinite(Number(resp.speed))) {
        state.currentSpeed = utils.roundSpeed(resp.speed);
      }
    } else {
      state.hasVideo = false;
      state.videoCount = 0;
    }
  }

  async function handleGlobalToggle() {
    const enabled = els.globalToggle.checked;
    state.settings = await storage.saveSettings({ enabled });
    await refreshTabStatus();
    renderAll();
  }

  async function handleSetSpeed(speed) {
    const clamped = utils.clampSpeed(speed, state.settings.minSpeed, state.settings.maxSpeed);
    const resp = await sendTabMessage(state.tabId, { type: "SET_SPEED", speed: clamped });
    if (resp && Number.isFinite(Number(resp.speed))) {
      state.currentSpeed = utils.roundSpeed(resp.speed);
    } else {
      state.currentSpeed = clamped;
    }
    if (state.settings.rememberSpeed) {
      state.settings = await storage.saveSettings({ lastSpeed: state.currentSpeed });
    }
    renderAll();
  }

  async function handleAdjustSpeed(delta) {
    const resp = await sendTabMessage(state.tabId, { type: "ADJUST_SPEED", delta });
    if (resp && Number.isFinite(Number(resp.speed))) {
      state.currentSpeed = utils.roundSpeed(resp.speed);
    } else {
      state.currentSpeed = utils.clampSpeed(
        state.currentSpeed + delta,
        state.settings.minSpeed,
        state.settings.maxSpeed
      );
    }
    if (state.settings.rememberSpeed) {
      state.settings = await storage.saveSettings({ lastSpeed: state.currentSpeed });
    }
    renderAll();
  }

  async function handleResetSpeed() {
    const resp = await sendTabMessage(state.tabId, { type: "RESET_SPEED" });
    if (resp && Number.isFinite(Number(resp.speed))) {
      state.currentSpeed = utils.roundSpeed(resp.speed);
    } else {
      state.currentSpeed = state.settings.defaultSpeed;
    }
    if (state.settings.rememberSpeed) {
      state.settings = await storage.saveSettings({ lastSpeed: state.currentSpeed });
    }
    renderAll();
  }

  async function handleToggleSite() {
    if (!state.hostname || state.isRestrictedPage) {
      return;
    }
    const host = state.hostname;
    const { siteListMode, disabledSites, allowedSites } = state.settings;
    const currentlyEnabled = utils.isSiteEnabled(host, state.settings);

    if (siteListMode === "allowlist") {
      const nextAllowed = currentlyEnabled
        ? allowedSites.filter((d) => host !== d && !host.endsWith("." + d))
        : [...allowedSites, host];
      state.settings = await storage.saveSettings({ allowedSites: nextAllowed });
    } else {
      const nextDisabled = currentlyEnabled
        ? [...disabledSites, host]
        : disabledSites.filter((d) => host !== d && !host.endsWith("." + d));
      state.settings = await storage.saveSettings({ disabledSites: nextDisabled });
    }

    await refreshTabStatus();
    renderAll();
  }

  async function handleToggleOverlay() {
    const currentMode = state.settings.overlay.mode;
    let nextMode;
    if (currentMode === "none") {
      nextMode = state.previousOverlayMode && state.previousOverlayMode !== "none"
        ? state.previousOverlayMode
        : "always";
    } else {
      state.previousOverlayMode = currentMode;
      nextMode = "none";
    }

    if (state.tabId !== null && !state.isRestrictedPage) {
      const resp = await sendTabMessage(state.tabId, { type: "TOGGLE_OVERLAY", mode: nextMode });
      if (resp && resp.ok && resp.mode) {
        state.settings = {
          ...state.settings,
          overlay: { ...state.settings.overlay, mode: resp.mode }
        };
        renderAll();
        return;
      }
    }

    state.settings = await storage.saveSettings({
      overlay: { mode: nextMode }
    });
    renderAll();
  }

  function handleOpenOptions() {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    }
  }

  function bindEvents() {
    els.globalToggle.addEventListener("change", handleGlobalToggle);
    els.btnDecrease.addEventListener("click", () => handleAdjustSpeed(-state.settings.speedStep));
    els.btnIncrease.addEventListener("click", () => handleAdjustSpeed(state.settings.speedStep));
    els.btnReset.addEventListener("click", handleResetSpeed);
    els.btnToggleSite.addEventListener("click", handleToggleSite);
    els.btnToggleOverlay.addEventListener("click", handleToggleOverlay);
    els.btnOpenOptions.addEventListener("click", handleOpenOptions);

    storage.onChanged((payload) => {
      if (payload.settings) {
        state.settings = payload.settings;
        renderAll();
      }
    });
  }

  async function init() {
    state.settings = await storage.getSettings();
    if (state.settings.overlay.mode !== "none") {
      state.previousOverlayMode = state.settings.overlay.mode;
    }

    const tab = await queryActiveTab();
    if (tab) {
      state.tabId = tab.id;
      state.isRestrictedPage = isRestrictedUrl(tab.url);
      state.hostname = state.isRestrictedPage ? "" : utils.getHostname(tab.url);
    } else {
      state.isRestrictedPage = true;
    }

    await refreshTabStatus();
    bindEvents();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
