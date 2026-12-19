(function () {
  "use strict";

  const { DEFAULTS, utils, storage, shortcuts } = globalThis.Yapless;

  const state = {
    settings: null,
    stats: null,
    recordingAction: null,
    toastTimer: null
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

  function showSavedToast() {
    const toast = document.getElementById("save-toast");
    if (!toast) return;
    toast.classList.add("visible");
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    state.toastTimer = setTimeout(() => {
      toast.classList.remove("visible");
    }, 1500);
  }

  async function updateSettings(partial) {
    state.settings = await storage.saveSettings(partial);
    renderAll();
    showSavedToast();
  }

  /* Tabs */
  function initTabs() {
    const navItems = document.querySelectorAll(".nav-item[data-tab]");
    const panels = document.querySelectorAll(".tab-panel");

    navItems.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        navItems.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        panels.forEach((panel) => {
          const match = panel.id === `panel-${target}`;
          panel.classList.toggle("active", match);
          panel.hidden = !match;
        });
      });
    });
  }

  /* Renderers */
  function renderGeneral() {
    const s = state.settings;
    document.getElementById("opt-enabled").checked = s.enabled;
    document.getElementById("opt-youtube-enabled").checked = s.youtubeEnabled;
    document.getElementById("opt-html5-enabled").checked = s.html5Enabled;
    document.getElementById("opt-remember-speed").checked = s.rememberSpeed;

    document.querySelectorAll("#site-mode-segmented .seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === s.siteListMode);
    });

    const listEl = document.getElementById("site-rules-list");
    const emptyEl = document.getElementById("site-rules-empty");
    const sites = s.siteListMode === "allowlist" ? s.allowedSites : s.disabledSites;

    listEl.innerHTML = "";
    emptyEl.hidden = sites.length > 0;

    sites.forEach((domain) => {
      const li = document.createElement("li");
      li.className = "chip";
      const label = document.createElement("span");
      label.textContent = domain;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "chip-remove";
      removeBtn.setAttribute("aria-label", `Remove ${domain}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => handleRemoveSite(domain));
      li.append(label, removeBtn);
      listEl.appendChild(li);
    });
  }

  function renderPlayback() {
    const s = state.settings;
    document.getElementById("opt-speed-step").value = s.speedStep;
    document.getElementById("opt-min-speed").value = s.minSpeed;
    document.getElementById("opt-max-speed").value = s.maxSpeed;
    document.getElementById("opt-default-speed").value = s.defaultSpeed;
    document.getElementById("opt-shift-wheel").checked = s.shiftWheelEnabled;

    document.querySelectorAll("#step-pills .pill-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.step) === s.speedStep);
    });

    document.querySelectorAll("#max-speed-pills .pill-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.max) === s.maxSpeed);
    });

    const presetsEl = document.getElementById("presets-list");
    presetsEl.innerHTML = "";
    s.presets.forEach((preset) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const label = document.createElement("span");
      label.textContent = utils.formatSpeed(preset, true);
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "chip-remove";
      removeBtn.setAttribute("aria-label", `Remove preset ${preset}x`);
      removeBtn.textContent = "×";
      removeBtn.disabled = s.presets.length <= 1;
      removeBtn.addEventListener("click", () => handleRemovePreset(preset));
      chip.append(label, removeBtn);
      presetsEl.appendChild(chip);
    });
  }

  function renderShortcuts() {
    const sc = state.settings.shortcuts;
    ["increase", "decrease", "reset"].forEach((action) => {
      const btn = document.getElementById(`shortcut-${action}`);
      const label = btn.querySelector(".shortcut-label");
      const isRecording = state.recordingAction === action;
      btn.classList.toggle("recording", isRecording);
      label.textContent = isRecording ? "Press a key…" : shortcuts.formatShortcut(sc[action]);
    });
  }

  function renderOverlay() {
    const ov = state.settings.overlay;
    document.querySelectorAll("#overlay-mode-segmented .seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === ov.mode);
    });

    document.querySelectorAll("#overlay-position-grid .pos-cell").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.pos === ov.position);
    });

    document.getElementById("opt-overlay-opacity").value = ov.opacity;
    document.getElementById("val-overlay-opacity").textContent = `${Math.round(ov.opacity * 100)}%`;

    document.getElementById("opt-overlay-bg-opacity").value = ov.bgOpacity;
    document.getElementById("val-overlay-bg-opacity").textContent = `${Math.round(ov.bgOpacity * 100)}%`;

    document.querySelectorAll("#overlay-size-segmented .seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.size === ov.size);
    });

    document.getElementById("opt-overlay-duration").value = ov.displayDuration;
    document.getElementById("opt-overlay-rounded").checked = ov.rounded;
    document.getElementById("opt-overlay-buttons").checked = ov.showButtons;
    document.getElementById("opt-overlay-settings-icon").checked = ov.showSettingsIcon;
  }

  function renderAppearance() {
    const theme = state.settings.theme;
    applyTheme(theme);
    document.querySelectorAll("#theme-selector .theme-card").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.theme === theme);
    });
  }

  function renderStatistics() {
    const st = state.stats;
    document.getElementById("stat-time-saved").textContent = utils.formatDuration(st.timeSavedSeconds);
    document.getElementById("stat-total-watched").textContent = utils.formatDuration(st.totalWatchedSeconds);
  }

  function renderAll() {
    if (!state.settings) return;
    renderGeneral();
    renderPlayback();
    renderShortcuts();
    renderOverlay();
    renderAppearance();
    if (state.stats) {
      renderStatistics();
    }
  }

  /* Handlers */
  async function handleRemoveSite(domain) {
    const key = state.settings.siteListMode === "allowlist" ? "allowedSites" : "disabledSites";
    const next = state.settings[key].filter((d) => d !== domain);
    await updateSettings({ [key]: next });
  }

  async function handleRemovePreset(val) {
    if (state.settings.presets.length <= 1) return;
    const next = state.settings.presets.filter((p) => p !== val);
    await updateSettings({ presets: next });
  }

  function showShortcutError(msg) {
    const errEl = document.getElementById("shortcut-error");
    if (!msg) {
      errEl.hidden = true;
      errEl.textContent = "";
      return;
    }
    errEl.textContent = msg;
    errEl.hidden = false;
  }

  function stopRecording() {
    state.recordingAction = null;
    renderShortcuts();
  }

  function bindEvents() {
    // General toggles
    document.getElementById("opt-enabled").addEventListener("change", (e) => {
      updateSettings({ enabled: e.target.checked });
    });
    document.getElementById("opt-youtube-enabled").addEventListener("change", (e) => {
      updateSettings({ youtubeEnabled: e.target.checked });
    });
    document.getElementById("opt-html5-enabled").addEventListener("change", (e) => {
      updateSettings({ html5Enabled: e.target.checked });
    });
    document.getElementById("opt-remember-speed").addEventListener("change", (e) => {
      updateSettings({ rememberSpeed: e.target.checked });
    });

    // Site list mode
    document.querySelectorAll("#site-mode-segmented .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ siteListMode: btn.dataset.mode });
      });
    });

    // Add site domain
    document.getElementById("site-add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("site-domain-input");
      const norm = utils.normalizeSiteEntry(input.value);
      if (!norm) return;
      const key = state.settings.siteListMode === "allowlist" ? "allowedSites" : "disabledSites";
      if (!state.settings[key].includes(norm)) {
        await updateSettings({ [key]: [...state.settings[key], norm] });
      }
      input.value = "";
    });

    // Restore defaults
    document.getElementById("btn-restore-defaults").addEventListener("click", async () => {
      state.settings = await storage.resetSettings();
      showShortcutError("");
      renderAll();
      showSavedToast();
    });

    // Playback
    document.querySelectorAll("#step-pills .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ speedStep: Number(btn.dataset.step) });
      });
    });

    document.getElementById("opt-speed-step").addEventListener("change", (e) => {
      updateSettings({ speedStep: Number(e.target.value) });
    });

    document.getElementById("opt-min-speed").addEventListener("change", (e) => {
      updateSettings({ minSpeed: Number(e.target.value) });
    });

    document.querySelectorAll("#max-speed-pills .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ maxSpeed: Number(btn.dataset.max) });
      });
    });

    document.getElementById("opt-max-speed").addEventListener("change", (e) => {
      updateSettings({ maxSpeed: Number(e.target.value) });
    });

    document.getElementById("opt-default-speed").addEventListener("change", (e) => {
      updateSettings({ defaultSpeed: Number(e.target.value) });
    });

    document.getElementById("opt-shift-wheel").addEventListener("change", (e) => {
      updateSettings({ shiftWheelEnabled: e.target.checked });
    });

    document.getElementById("preset-add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("preset-value-input");
      const val = utils.roundSpeed(Number(input.value));
      if (!Number.isFinite(val) || val <= 0 || val > 32) return;
      if (!state.settings.presets.includes(val)) {
        await updateSettings({ presets: [...state.settings.presets, val] });
      }
      input.value = "";
    });

    document.getElementById("btn-reset-presets").addEventListener("click", () => {
      updateSettings({ presets: DEFAULTS.presets.slice() });
    });

    // Shortcuts recorder
    document.querySelectorAll(".shortcut-recorder").forEach((btn) => {
      btn.addEventListener("click", () => {
        showShortcutError("");
        state.recordingAction = btn.dataset.action;
        renderShortcuts();
      });
    });

    document.addEventListener("keydown", async (e) => {
      if (!state.recordingAction) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        stopRecording();
        return;
      }

      const binding = shortcuts.eventToBinding(e);
      if (!binding) {
        return; // Ignore standalone modifier presses
      }

      const conflictKey = shortcuts.findConflict(state.settings.shortcuts, state.recordingAction, binding);
      if (conflictKey) {
        const names = { increase: "Increase speed", decrease: "Decrease speed", reset: "Reset speed" };
        showShortcutError(
          `Shortcut "${shortcuts.formatShortcut(binding)}" conflicts with "${names[conflictKey] || conflictKey}".`
        );
        stopRecording();
        return;
      }

      const action = state.recordingAction;
      state.recordingAction = null;
      showShortcutError("");
      await updateSettings({
        shortcuts: {
          [action]: binding
        }
      });
    });

    document.getElementById("btn-reset-shortcuts").addEventListener("click", async () => {
      showShortcutError("");
      await updateSettings({
        shortcuts: {
          increase: { ...DEFAULTS.shortcuts.increase },
          decrease: { ...DEFAULTS.shortcuts.decrease },
          reset: { ...DEFAULTS.shortcuts.reset }
        }
      });
    });

    // Overlay
    document.querySelectorAll("#overlay-mode-segmented .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ overlay: { mode: btn.dataset.mode } });
      });
    });

    document.querySelectorAll("#overlay-position-grid .pos-cell").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ overlay: { position: btn.dataset.pos } });
      });
    });

    document.getElementById("opt-overlay-opacity").addEventListener("input", (e) => {
      document.getElementById("val-overlay-opacity").textContent = `${Math.round(Number(e.target.value) * 100)}%`;
    });
    document.getElementById("opt-overlay-opacity").addEventListener("change", (e) => {
      updateSettings({ overlay: { opacity: Number(e.target.value) } });
    });

    document.getElementById("opt-overlay-bg-opacity").addEventListener("input", (e) => {
      document.getElementById("val-overlay-bg-opacity").textContent = `${Math.round(Number(e.target.value) * 100)}%`;
    });
    document.getElementById("opt-overlay-bg-opacity").addEventListener("change", (e) => {
      updateSettings({ overlay: { bgOpacity: Number(e.target.value) } });
    });

    document.querySelectorAll("#overlay-size-segmented .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ overlay: { size: btn.dataset.size } });
      });
    });

    document.getElementById("opt-overlay-duration").addEventListener("change", (e) => {
      updateSettings({ overlay: { displayDuration: Number(e.target.value) } });
    });

    document.getElementById("opt-overlay-rounded").addEventListener("change", (e) => {
      updateSettings({ overlay: { rounded: e.target.checked } });
    });

    document.getElementById("opt-overlay-buttons").addEventListener("change", (e) => {
      updateSettings({ overlay: { showButtons: e.target.checked } });
    });

    document.getElementById("opt-overlay-settings-icon").addEventListener("change", (e) => {
      updateSettings({ overlay: { showSettingsIcon: e.target.checked } });
    });

    // Appearance
    document.querySelectorAll("#theme-selector .theme-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        updateSettings({ theme: btn.dataset.theme });
      });
    });

    // Statistics
    document.getElementById("btn-reset-stats").addEventListener("click", async () => {
      state.stats = await storage.resetStats();
      renderStatistics();
      showSavedToast();
    });

    // Sync across tabs/popup
    storage.onChanged((payload) => {
      if (payload.settings) {
        state.settings = payload.settings;
      }
      if (payload.stats) {
        state.stats = payload.stats;
      }
      renderAll();
    });
  }

  async function init() {
    initTabs();
    const [settings, stats] = await Promise.all([storage.getSettings(), storage.getStats()]);
    state.settings = settings;
    state.stats = stats;
    bindEvents();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
