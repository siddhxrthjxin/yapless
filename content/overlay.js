(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  const OVERLAY_STYLES = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      -webkit-font-smoothing: antialiased;
      user-select: none;
      pointer-events: none;
    }

    .yapless-pill {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #f4f5f7;
      background-color: rgba(15, 17, 21, var(--yapless-bg-opacity, 0.78));
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
      font-size: 12px;
      font-weight: 600;
      line-height: 1;
      opacity: var(--yapless-opacity, 0.9);
      transition: opacity 180ms ease, transform 160ms ease, background-color 160ms ease;
    }

    .yapless-pill.is-rounded {
      border-radius: 9999px;
    }

    .yapless-pill.is-compact {
      padding: 3px 5px;
      gap: 2px;
      font-size: 11px;
    }

    .yapless-pill.is-simple {
      padding: 4px 8px;
      gap: 0;
    }

    .yapless-pill.is-hidden {
      opacity: 0;
      pointer-events: none;
      transform: translateY(-2px);
    }

    .yapless-pill.theme-light {
      color: #111318;
      background-color: rgba(255, 255, 255, var(--yapless-bg-opacity, 0.78));
      border-color: rgba(17, 19, 24, 0.12);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
    }

    .yapless-btn {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      border-radius: 4px;
      cursor: pointer;
      color: inherit;
      opacity: 0.84;
      transition: background-color 120ms ease, opacity 120ms ease;
    }

    .yapless-pill.is-rounded .yapless-btn {
      border-radius: 9999px;
    }

    .yapless-pill.is-compact .yapless-btn {
      width: 17px;
      height: 17px;
    }

    .yapless-btn:hover {
      opacity: 1;
      background-color: rgba(255, 255, 255, 0.14);
    }

    .yapless-pill.theme-light .yapless-btn:hover {
      background-color: rgba(17, 19, 24, 0.08);
    }

    .yapless-btn:active {
      transform: scale(0.92);
    }

    .yapless-speed {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 38px;
      padding: 0 4px;
      height: 20px;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
      cursor: pointer;
      border-radius: 4px;
      transition: background-color 120ms ease;
    }

    .yapless-pill.is-compact .yapless-speed {
      min-width: 34px;
      height: 17px;
      padding: 0 3px;
    }

    .yapless-pill.is-simple .yapless-speed {
      min-width: auto;
      padding: 0 2px;
      cursor: default;
    }

    .yapless-speed:hover {
      background-color: rgba(255, 255, 255, 0.1);
    }

    .yapless-pill.theme-light .yapless-speed:hover {
      background-color: rgba(17, 19, 24, 0.06);
    }

    .yapless-pill.is-simple .yapless-speed:hover {
      background-color: transparent;
    }

    .yapless-btn svg {
      width: 12px;
      height: 12px;
      stroke: currentColor;
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      pointer-events: none;
    }

    .yapless-pill.is-compact .yapless-btn svg {
      width: 11px;
      height: 11px;
    }
  `;

  const POSITION_STYLES = {
    "top-left": { top: "12px", left: "12px", right: "auto", bottom: "auto", transform: "none" },
    "top-middle": { top: "12px", left: "50%", right: "auto", bottom: "auto", transform: "translateX(-50%)" },
    "top-right": { top: "12px", left: "auto", right: "12px", bottom: "auto", transform: "none" },
    "bottom-left": { top: "auto", left: "12px", right: "auto", bottom: "48px", transform: "none" },
    "bottom-middle": { top: "auto", left: "50%", right: "auto", bottom: "48px", transform: "translateX(-50%)" },
    "bottom-right": { top: "auto", left: "auto", right: "12px", bottom: "48px", transform: "none" }
  };

  class OverlayManager {
    constructor(options = {}) {
      this.settings = options.settings || Yapless.DEFAULTS;
      this.onDecrease = typeof options.onDecrease === "function" ? options.onDecrease : () => {};
      this.onIncrease = typeof options.onIncrease === "function" ? options.onIncrease : () => {};
      this.onReset = typeof options.onReset === "function" ? options.onReset : () => {};

      this.host = null;
      this.shadow = null;
      this.pill = null;
      this.decBtn = null;
      this.incBtn = null;
      this.speedBtn = null;
      this.settingsBtn = null;

      this.activeVideo = null;
      this.currentContainer = null;
      this._origContainerPos = null;
      this.currentSpeed = 1.0;
      this.hideTimer = null;
      this.destroyed = false;

      this._onFullscreenChange = this._handleFullscreenChange.bind(this);
      this._onSystemThemeChange = this._applyAppearance.bind(this);
      this._mediaQuery =
        typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-color-scheme: dark)")
          : null;
    }

    init() {
      if (this.destroyed) {
        return;
      }
      this._createHost();
      document.addEventListener("fullscreenchange", this._onFullscreenChange, true);
      if (this._mediaQuery && typeof this._mediaQuery.addEventListener === "function") {
        this._mediaQuery.addEventListener("change", this._onSystemThemeChange);
      }
      this._applyAppearance();
      this._syncVisibility(false);
    }

    destroy() {
      if (this.destroyed) {
        return;
      }
      this.destroyed = true;
      this._clearHideTimer();
      this._restoreContainerPosition();

      document.removeEventListener("fullscreenchange", this._onFullscreenChange, true);
      if (this._mediaQuery && typeof this._mediaQuery.removeEventListener === "function") {
        this._mediaQuery.removeEventListener("change", this._onSystemThemeChange);
      }

      if (this.host && this.host.parentNode) {
        this.host.parentNode.removeChild(this.host);
      }
      this.host = null;
      this.shadow = null;
      this.currentContainer = null;
      this.activeVideo = null;
    }

    updateSettings(newSettings) {
      this.settings = newSettings || Yapless.DEFAULTS;
      this._applyAppearance();
      this._syncVisibility(false);
    }

    setActiveVideo(video) {
      this.activeVideo = video || null;
      if (!this.activeVideo) {
        this._detachHost();
        return;
      }
      this.currentSpeed = Yapless.utils.roundSpeed(this.activeVideo.playbackRate || 1.0);
      this._renderSpeed();
      this._attachToVideoContainer(this.activeVideo);
      this._syncVisibility(false);
    }

    setSpeed(speed, fromUserAction = false) {
      this.currentSpeed = Yapless.utils.roundSpeed(speed);
      this._renderSpeed();
      if (fromUserAction) {
        this.flash();
      }
    }

    flash() {
      if (!this.activeVideo || !this.host || !this.pill) {
        return;
      }
      const mode = this._getOverlaySettings().mode;
      if (mode === "none") {
        return;
      }
      this.host.hidden = false;
      this.pill.classList.remove("is-hidden");

      if (mode === "hide-show") {
        this._clearHideTimer();
        const duration = this._getOverlaySettings().displayDuration || 1200;
        this.hideTimer = setTimeout(() => {
          if (this.pill && this._getOverlaySettings().mode === "hide-show") {
            this.pill.classList.add("is-hidden");
          }
        }, duration);
      }
    }

    _getOverlaySettings() {
      return (this.settings && this.settings.overlay) || Yapless.DEFAULTS.overlay;
    }

    _createHost() {
      if (this.host) {
        return;
      }
      const host = document.createElement("div");
      host.setAttribute("data-yapless-overlay", "true");
      host.hidden = true;

      const shadow = host.attachShadow({ mode: "open" });

      const style = document.createElement("style");
      style.textContent = OVERLAY_STYLES;
      shadow.appendChild(style);

      const pill = document.createElement("div");
      pill.className = "yapless-pill";

      const decBtn = document.createElement("button");
      decBtn.type = "button";
      decBtn.className = "yapless-btn yapless-dec";
      decBtn.title = "Decrease speed";
      decBtn.setAttribute("aria-label", "Decrease speed");
      decBtn.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><line x1="3" y1="8" x2="13" y2="8"/></svg>`;

      const speedBtn = document.createElement("button");
      speedBtn.type = "button";
      speedBtn.className = "yapless-speed";
      speedBtn.title = "Click to reset speed";
      speedBtn.setAttribute("aria-label", "Playback speed");
      speedBtn.textContent = "1.00×";

      const incBtn = document.createElement("button");
      incBtn.type = "button";
      incBtn.className = "yapless-btn yapless-inc";
      incBtn.title = "Increase speed";
      incBtn.setAttribute("aria-label", "Increase speed");
      incBtn.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><line x1="8" y1="3" x2="8" y2="13"/><line x1="3" y1="8" x2="13" y2="8"/></svg>`;

      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "yapless-btn yapless-settings";
      settingsBtn.title = "Yapless settings";
      settingsBtn.setAttribute("aria-label", "Open Yapless settings");
      settingsBtn.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M13.2 8a5.2 5.2 0 0 0-.08-.9l1.34-1.04-1.2-2.08-1.6.5a5.3 5.3 0 0 0-1.56-.9L9.8 2H7.4l-.3 1.58a5.3 5.3 0 0 0-1.56.9l-1.6-.5-1.2 2.08 1.34 1.04a5.2 5.2 0 0 0 0 1.8L2.74 9.94l1.2 2.08 1.6-.5c.47.38 1 .69 1.56.9L7.4 14h2.4l.3-1.58c.56-.21 1.09-.52 1.56-.9l1.6.5 1.2-2.08-1.34-1.04c.05-.3.08-.6.08-.9z"/></svg>`;

      const stopEvents = ["mousedown", "pointerdown", "mouseup", "dblclick"];
      for (let i = 0; i < stopEvents.length; i++) {
        pill.addEventListener(stopEvents[i], (e) => {
          e.stopPropagation();
        });
      }
      pill.addEventListener("click", (e) => {
        e.stopPropagation();
      });

      decBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onDecrease();
      });

      incBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onIncrease();
      });

      speedBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this._getOverlaySettings().mode !== "simple") {
          this.onReset();
        }
      });

      settingsBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
          chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" }).catch(() => {});
        }
      });

      pill.appendChild(decBtn);
      pill.appendChild(speedBtn);
      pill.appendChild(incBtn);
      pill.appendChild(settingsBtn);
      shadow.appendChild(pill);

      this.host = host;
      this.shadow = shadow;
      this.pill = pill;
      this.decBtn = decBtn;
      this.incBtn = incBtn;
      this.speedBtn = speedBtn;
      this.settingsBtn = settingsBtn;
    }

    _resolveContainer(video) {
      if (!video || !video.isConnected) {
        return null;
      }

      const fsEl = document.fullscreenElement;
      if (fsEl && fsEl !== video && fsEl.contains(video)) {
        return fsEl;
      }

      if (typeof video.closest === "function") {
        const ytPlayer = video.closest("#movie_player, .html5-video-player");
        if (ytPlayer) {
          return ytPlayer;
        }
        const commonPlayer = video.closest(
          ".vp-video-wrapper, .vp-player-ui-container, .video-js, .plyr, .jwplayer, [data-player]"
        );
        if (commonPlayer) {
          return commonPlayer;
        }
      }

      const parent = video.parentElement;
      if (parent && parent !== document.documentElement) {
        return parent;
      }

      return document.body || document.documentElement;
    }

    _attachToVideoContainer(video) {
      if (!this.host || !video) {
        return;
      }
      const container = this._resolveContainer(video);
      if (!container) {
        return;
      }

      if (this.currentContainer && this.currentContainer !== container) {
        this._restoreContainerPosition();
      }

      const isRootContainer = container === document.body || container === document.documentElement;
      if (isRootContainer) {
        this.host.setAttribute("data-yapless-fixed", "true");
      } else {
        this.host.removeAttribute("data-yapless-fixed");
        try {
          const computed = global.getComputedStyle(container);
          if (computed && computed.position === "static") {
            if (this.currentContainer !== container) {
              this._origContainerPos = container.style.position;
            }
            container.style.position = "relative";
          }
        } catch (_err) {
          // ignore
        }
      }

      if (this.host.parentElement !== container) {
        container.appendChild(this.host);
      }
      this.currentContainer = container;
    }

    _restoreContainerPosition() {
      if (this.currentContainer && this._origContainerPos !== null) {
        try {
          this.currentContainer.style.position = this._origContainerPos;
        } catch (_err) {
          // ignore
        }
      }
      this._origContainerPos = null;
    }

    _detachHost() {
      this._clearHideTimer();
      this._restoreContainerPosition();
      if (this.host) {
        this.host.hidden = true;
        if (this.host.parentNode) {
          this.host.parentNode.removeChild(this.host);
        }
      }
      this.currentContainer = null;
    }

    _handleFullscreenChange() {
      if (this.activeVideo && this.activeVideo.isConnected) {
        this._attachToVideoContainer(this.activeVideo);
      }
    }

    _resolveTheme() {
      const theme = (this.settings && this.settings.theme) || "dark";
      if (theme === "system") {
        return this._mediaQuery && this._mediaQuery.matches ? "dark" : "light";
      }
      return theme === "light" ? "light" : "dark";
    }

    _applyAppearance() {
      if (!this.host || !this.pill) {
        return;
      }
      const cfg = this._getOverlaySettings();
      const pos = POSITION_STYLES[cfg.position] || POSITION_STYLES["top-right"];

      this.host.style.top = pos.top;
      this.host.style.left = pos.left;
      this.host.style.right = pos.right;
      this.host.style.bottom = pos.bottom;
      this.host.style.transform = pos.transform;

      this.pill.style.setProperty("--yapless-opacity", String(cfg.opacity));
      this.pill.style.setProperty("--yapless-bg-opacity", String(cfg.bgOpacity));

      const isLight = this._resolveTheme() === "light";
      this.pill.classList.toggle("theme-light", isLight);
      this.pill.classList.toggle("is-compact", cfg.size === "compact");
      this.pill.classList.toggle("is-rounded", Boolean(cfg.rounded));
      this.pill.classList.toggle("is-simple", cfg.mode === "simple");

      const showButtons = cfg.mode !== "simple" && Boolean(cfg.showButtons);
      const showSettings = cfg.mode !== "simple" && Boolean(cfg.showSettingsIcon);

      if (this.decBtn) this.decBtn.style.display = showButtons ? "inline-flex" : "none";
      if (this.incBtn) this.incBtn.style.display = showButtons ? "inline-flex" : "none";
      if (this.settingsBtn) this.settingsBtn.style.display = showSettings ? "inline-flex" : "none";

      this._renderSpeed();
    }

    _renderSpeed() {
      if (!this.speedBtn) {
        return;
      }
      const cfg = this._getOverlaySettings();
      const compact = cfg.mode === "simple" || cfg.size === "compact";
      this.speedBtn.textContent = Yapless.utils.formatSpeed(this.currentSpeed, compact);
    }

    _syncVisibility(isUserAction) {
      if (!this.host || !this.pill) {
        return;
      }
      if (!this.activeVideo) {
        this.host.hidden = true;
        return;
      }

      const mode = this._getOverlaySettings().mode;
      this._clearHideTimer();

      if (mode === "none") {
        this.host.hidden = true;
        return;
      }

      this.host.hidden = false;

      if (mode === "hide-show") {
        if (isUserAction) {
          this.flash();
        } else {
          this.pill.classList.add("is-hidden");
        }
      } else {
        this.pill.classList.remove("is-hidden");
      }
    }

    _clearHideTimer() {
      if (this.hideTimer) {
        clearTimeout(this.hideTimer);
        this.hideTimer = null;
      }
    }
  }

  Yapless.OverlayManager = OverlayManager;
})(globalThis);
