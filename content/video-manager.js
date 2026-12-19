(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  const RATE_APPLY_GRACE_MS = 350;
  const LOAD_RESET_WINDOW_MS = 1800;
  const STATS_TICK_MS = 1000;
  const STATS_FLUSH_INTERVAL_MS = 15000;
  const MAX_TICK_ELAPSED_SEC = 5;

  class VideoManager {
    constructor(options = {}) {
      this.settings = options.settings || Yapless.DEFAULTS;
      this.onActiveVideoChange = typeof options.onActiveVideoChange === "function" ? options.onActiveVideoChange : () => {};
      this.onSpeedChange = typeof options.onSpeedChange === "function" ? options.onSpeedChange : () => {};
      this.onVideosChange = typeof options.onVideosChange === "function" ? options.onVideosChange : () => {};

      this.videos = new Set();
      this.videoMeta = new WeakMap();
      this.observedRoots = new WeakSet();
      this.observers = [];
      this.activeVideo = null;
      this.sessionSpeed = null;
      this.destroyed = false;

      this._lastUrl = typeof location !== "undefined" ? location.href : "";
      this._lastNavigateTime = 0;

      // Active playback stats accumulator
      this._lastStatsTick = Date.now();
      this._pendingSavedSec = 0;
      this._pendingWatchedSec = 0;
      this._lastFlushTime = Date.now();
      this._statsTimer = null;
      this._urlCheckTimer = null;
      this._rescanQueued = false;

      this._onNavigate = this._handleNavigation.bind(this);
      this._onVisibilityChange = this._handleVisibilityChange.bind(this);
      this._onPageHide = this._handlePageHide.bind(this);
    }

    init() {
      if (this.destroyed) {
        return;
      }

      this._scanRoot(document);
      this._observeRoot(document.documentElement || document);

      window.addEventListener("yt-navigate-finish", this._onNavigate, true);
      window.addEventListener("popstate", this._onNavigate, true);
      window.addEventListener("hashchange", this._onNavigate, true);
      document.addEventListener("visibilitychange", this._onVisibilityChange, true);
      window.addEventListener("pagehide", this._onPageHide, true);

      this._statsTimer = setInterval(() => this._tickStats(), STATS_TICK_MS);
      // Fallback URL check for SPAs that use history.pushState without firing yt-navigate-finish
      this._urlCheckTimer = setInterval(() => {
        if (typeof location !== "undefined" && location.href !== this._lastUrl) {
          this._handleNavigation();
        }
      }, 1000);

      this._updateActiveVideo();
    }

    destroy() {
      if (this.destroyed) {
        return;
      }
      this.destroyed = true;

      this._flushStats(true);

      if (this._statsTimer) {
        clearInterval(this._statsTimer);
        this._statsTimer = null;
      }
      if (this._urlCheckTimer) {
        clearInterval(this._urlCheckTimer);
        this._urlCheckTimer = null;
      }

      window.removeEventListener("yt-navigate-finish", this._onNavigate, true);
      window.removeEventListener("popstate", this._onNavigate, true);
      window.removeEventListener("hashchange", this._onNavigate, true);
      document.removeEventListener("visibilitychange", this._onVisibilityChange, true);
      window.removeEventListener("pagehide", this._onPageHide, true);

      for (let i = 0; i < this.observers.length; i++) {
        try {
          this.observers[i].disconnect();
        } catch (_err) {
          // ignore
        }
      }
      this.observers = [];

      for (const video of this.videos) {
        this._detachVideo(video);
      }
      this.videos.clear();
      this.activeVideo = null;
    }

    updateSettings(newSettings) {
      const prevRemember = this.settings ? this.settings.rememberSpeed : false;
      this.settings = newSettings || Yapless.DEFAULTS;

      const active = this.getActiveVideo();
      if (active) {
        const clamped = Yapless.utils.clampSpeed(
          active.playbackRate,
          this.settings.minSpeed,
          this.settings.maxSpeed
        );
        if (Math.abs(clamped - active.playbackRate) > 0.001) {
          this._applyRateToVideo(active, clamped);
          this.onSpeedChange(clamped, active);
        } else if (!prevRemember && this.settings.rememberSpeed && Number.isFinite(this.settings.lastSpeed)) {
          const target = Yapless.utils.clampSpeed(
            this.settings.lastSpeed,
            this.settings.minSpeed,
            this.settings.maxSpeed
          );
          this._applyRateToVideo(active, target);
          this.onSpeedChange(target, active);
        }
      }
    }

    getVideos() {
      this._pruneDisconnected();
      return Array.from(this.videos);
    }

    getActiveVideo() {
      this._pruneDisconnected();
      if (this.activeVideo && this.activeVideo.isConnected) {
        return this.activeVideo;
      }
      this._updateActiveVideo();
      return this.activeVideo;
    }

    getCurrentSpeed() {
      const video = this.getActiveVideo();
      if (video && Number.isFinite(video.playbackRate)) {
        return Yapless.utils.roundSpeed(video.playbackRate);
      }
      if (this.settings.rememberSpeed && Number.isFinite(this.settings.lastSpeed)) {
        return Yapless.utils.clampSpeed(
          this.settings.lastSpeed,
          this.settings.minSpeed,
          this.settings.maxSpeed
        );
      }
      return Yapless.utils.clampSpeed(
        this.settings.defaultSpeed,
        this.settings.minSpeed,
        this.settings.maxSpeed
      );
    }

    setSpeed(speed, options = {}) {
      const video = this.getActiveVideo();
      const target = Yapless.utils.clampSpeed(
        speed,
        this.settings.minSpeed,
        this.settings.maxSpeed
      );

      this.sessionSpeed = target;

      if (video) {
        this._applyRateToVideo(video, target);
        const meta = this.videoMeta.get(video);
        if (meta) {
          meta.targetSpeed = target;
        }
      }

      if (this.settings.rememberSpeed && !options.skipPersist && Yapless.storage) {
        Yapless.storage.saveSettings({ lastSpeed: target }).catch(() => {});
      }

      this.onSpeedChange(target, video);
      return target;
    }

    adjustSpeed(delta) {
      const step = Number.isFinite(Number(delta)) ? Number(delta) : this.settings.speedStep;
      const current = this.getCurrentSpeed();
      const next = Yapless.utils.roundSpeed(current + step);
      return this.setSpeed(next);
    }

    resetSpeed() {
      return this.setSpeed(this.settings.defaultSpeed);
    }

    _handleNavigation() {
      this._lastUrl = typeof location !== "undefined" ? location.href : this._lastUrl;
      this._lastNavigateTime = Date.now();
      this._flushStats(false);
      this._queueRescan();
    }

    _handleVisibilityChange() {
      if (document.hidden) {
        this._tickStats();
        this._flushStats(false);
      } else {
        this._lastStatsTick = Date.now();
      }
    }

    _handlePageHide() {
      this._tickStats();
      this._flushStats(true);
    }

    _queueRescan() {
      if (this._rescanQueued || this.destroyed) {
        return;
      }
      this._rescanQueued = true;
      queueMicrotask(() => {
        this._rescanQueued = false;
        if (this.destroyed) {
          return;
        }
        this._pruneDisconnected();
        this._scanRoot(document);
        this._updateActiveVideo();
      });
    }

    _observeRoot(root) {
      if (!root || this.observedRoots.has(root) || typeof MutationObserver === "undefined") {
        return;
      }
      this.observedRoots.add(root);

      const observer = new MutationObserver((mutations) => {
        if (this.destroyed) {
          return;
        }
        let changed = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.addedNodes) {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const node = m.addedNodes[j];
              if (node && node.nodeType === 1) {
                if (this._scanElement(node)) {
                  changed = true;
                }
              }
            }
          }
          if (m.removedNodes && m.removedNodes.length > 0) {
            for (let j = 0; j < m.removedNodes.length; j++) {
              const node = m.removedNodes[j];
              if (node && node.nodeType === 1) {
                if (node.tagName === "VIDEO" || (typeof node.querySelector === "function" && node.querySelector("video"))) {
                  changed = true;
                }
              }
            }
          }
        }
        if (changed) {
          this._pruneDisconnected();
          this._updateActiveVideo();
          this.onVideosChange(this.getVideos());
        }
      });

      observer.observe(root, { childList: true, subtree: true });
      this.observers.push(observer);
    }

    _scanRoot(root) {
      if (!root) {
        return false;
      }
      let added = false;
      if (typeof root.querySelectorAll === "function") {
        const list = root.querySelectorAll("video");
        for (let i = 0; i < list.length; i++) {
          if (this._attachVideo(list[i])) {
            added = true;
          }
        }
        const all = root.querySelectorAll("*");
        for (let i = 0; i < all.length; i++) {
          if (all[i].shadowRoot) {
            this._observeRoot(all[i].shadowRoot);
            if (this._scanRoot(all[i].shadowRoot)) {
              added = true;
            }
          }
        }
      }
      return added;
    }

    _scanElement(el) {
      let added = false;
      if (el.tagName === "VIDEO") {
        if (this._attachVideo(el)) {
          added = true;
        }
      }
      if (el.shadowRoot) {
        this._observeRoot(el.shadowRoot);
        if (this._scanRoot(el.shadowRoot)) {
          added = true;
        }
      }
      if (typeof el.querySelectorAll === "function") {
        const videos = el.querySelectorAll("video");
        for (let i = 0; i < videos.length; i++) {
          if (this._attachVideo(videos[i])) {
            added = true;
          }
        }
        const descendants = el.querySelectorAll("*");
        for (let i = 0; i < descendants.length; i++) {
          if (descendants[i].shadowRoot) {
            this._observeRoot(descendants[i].shadowRoot);
            if (this._scanRoot(descendants[i].shadowRoot)) {
              added = true;
            }
          }
        }
      }
      return added;
    }

    _attachVideo(video) {
      if (!video || this.videos.has(video)) {
        return false;
      }
      this.videos.add(video);

      const meta = {
        lastInteraction: 0,
        lastLoadTime: Date.now(),
        lastAppliedAt: 0,
        lastAppliedRate: null,
        targetSpeed: null,
        listeners: []
      };
      this.videoMeta.set(video, meta);

      const onInteract = () => {
        meta.lastInteraction = Date.now();
        this._updateActiveVideo(video);
      };

      const onPlay = () => {
        meta.lastInteraction = Date.now();
        this._updateActiveVideo(video);
        this._applyInitialOrRememberedSpeed(video, meta);
      };

      const onLoadStart = () => {
        meta.lastLoadTime = Date.now();
      };

      const onLoadedMetadata = () => {
        meta.lastLoadTime = Date.now();
        this._applyInitialOrRememberedSpeed(video, meta);
      };

      const onRateChange = () => {
        this._handleRateChange(video, meta);
      };

      const onPauseOrEnd = () => {
        this._tickStats();
        this._flushStats(false);
      };

      const add = (evt, fn, opts) => {
        video.addEventListener(evt, fn, opts);
        meta.listeners.push({ evt, fn, opts });
      };

      add("play", onPlay, true);
      add("playing", onInteract, true);
      add("pointerdown", onInteract, true);
      add("click", onInteract, true);
      add("focus", onInteract, true);
      add("loadstart", onLoadStart, true);
      add("loadedmetadata", onLoadedMetadata, true);
      add("ratechange", onRateChange, true);
      add("pause", onPauseOrEnd, true);
      add("ended", onPauseOrEnd, true);
      add("seeking", onPauseOrEnd, true);

      // Apply initial speed if video already has metadata
      if (video.readyState >= 1) {
        this._applyInitialOrRememberedSpeed(video, meta);
      }

      return true;
    }

    _detachVideo(video) {
      const meta = this.videoMeta.get(video);
      if (meta && Array.isArray(meta.listeners)) {
        for (let i = 0; i < meta.listeners.length; i++) {
          const { evt, fn, opts } = meta.listeners[i];
          try {
            video.removeEventListener(evt, fn, opts);
          } catch (_err) {
            // ignore
          }
        }
      }
      this.videoMeta.delete(video);
    }

    _pruneDisconnected() {
      let removed = false;
      for (const video of this.videos) {
        if (!video.isConnected) {
          this._detachVideo(video);
          this.videos.delete(video);
          if (this.activeVideo === video) {
            this.activeVideo = null;
          }
          removed = true;
        }
      }
      if (removed) {
        this.onVideosChange(Array.from(this.videos));
      }
    }

    _applyInitialOrRememberedSpeed(video, meta) {
      let desired = null;
      if (this.settings.rememberSpeed && Number.isFinite(this.settings.lastSpeed)) {
        desired = this.settings.lastSpeed;
      } else if (meta && meta.targetSpeed !== null) {
        desired = meta.targetSpeed;
      } else if (this.sessionSpeed !== null && this.settings.rememberSpeed) {
        desired = this.sessionSpeed;
      } else if (this.settings.defaultSpeed !== 1.0) {
        desired = this.settings.defaultSpeed;
      }

      if (desired === null) {
        return;
      }

      const clamped = Yapless.utils.clampSpeed(desired, this.settings.minSpeed, this.settings.maxSpeed);
      if (Math.abs(video.playbackRate - clamped) > 0.001) {
        this._applyRateToVideo(video, clamped);
        if (video === this.activeVideo) {
          this.onSpeedChange(clamped, video);
        }
      }
    }

    _handleRateChange(video, meta) {
      const now = Date.now();
      const currentRate = Yapless.utils.roundSpeed(video.playbackRate);

      // Ignore our own rate application
      if (
        meta.lastAppliedRate !== null &&
        now - meta.lastAppliedAt < RATE_APPLY_GRACE_MS &&
        Math.abs(currentRate - meta.lastAppliedRate) <= 0.01
      ) {
        return;
      }

      // If player reset speed right after video load / SPA navigation, reapply target speed
      const withinLoadWindow =
        now - meta.lastLoadTime < LOAD_RESET_WINDOW_MS ||
        now - this._lastNavigateTime < LOAD_RESET_WINDOW_MS;

      const target =
        meta.targetSpeed !== null
          ? meta.targetSpeed
          : this.settings.rememberSpeed
            ? this.settings.lastSpeed
            : null;

      if (
        withinLoadWindow &&
        target !== null &&
        Math.abs(currentRate - target) > 0.01
      ) {
        const clamped = Yapless.utils.clampSpeed(target, this.settings.minSpeed, this.settings.maxSpeed);
        this._applyRateToVideo(video, clamped);
        if (video === this.activeVideo) {
          this.onSpeedChange(clamped, video);
        }
        return;
      }

      // User-initiated or external rate change: sync UI without fighting
      meta.targetSpeed = currentRate;
      if (video === this.activeVideo) {
        this.sessionSpeed = currentRate;
        this.onSpeedChange(currentRate, video);
      }
    }

    _applyRateToVideo(video, rate) {
      if (!video) {
        return false;
      }
      const meta = this.videoMeta.get(video);
      if (meta) {
        meta.lastAppliedAt = Date.now();
        meta.lastAppliedRate = rate;
      }
      try {
        if ("preservesPitch" in video) {
          video.preservesPitch = true;
        }
        if ("mozPreservesPitch" in video) {
          video.mozPreservesPitch = true;
        }
        if ("webkitPreservesPitch" in video) {
          video.webkitPreservesPitch = true;
        }
        video.playbackRate = rate;
        return true;
      } catch (_err) {
        return false;
      }
    }

    _isVideoVisible(video) {
      if (!video || !video.isConnected || typeof video.getBoundingClientRect !== "function") {
        return { visible: false, area: 0 };
      }
      const rect = video.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return { visible: false, area: 0 };
      }
      const vw = global.innerWidth || document.documentElement.clientWidth || 0;
      const vh = global.innerHeight || document.documentElement.clientHeight || 0;
      const intersects =
        rect.bottom > 0 && rect.right > 0 && rect.top < vh && rect.left < vw;
      return {
        visible: intersects,
        area: rect.width * rect.height
      };
    }

    _scoreVideo(video) {
      if (!video || !video.isConnected) {
        return -1;
      }
      const meta = this.videoMeta.get(video);
      const { visible, area } = this._isVideoVisible(video);
      const isPlaying = !video.paused && !video.ended && video.readyState >= 2;
      const hasFocus = typeof document.hasFocus === "function" ? document.hasFocus() : true;

      let score = 0;
      if (isPlaying) score += 100000;
      if (visible) score += 10000;
      if (hasFocus) score += 1000;
      if (video.readyState >= 2) score += 500;
      if (area > 0) score += Math.min(400, Math.floor(area / 5000));
      if (meta && meta.lastInteraction > 0) {
        // Recent interaction boost (up to ~50000)
        const ageSec = Math.max(0, (Date.now() - meta.lastInteraction) / 1000);
        score += Math.max(0, 5000 - Math.min(5000, ageSec));
      }
      return score;
    }

    _updateActiveVideo(preferredVideo) {
      this._pruneDisconnected();

      let best = null;
      let bestScore = -1;

      if (preferredVideo && preferredVideo.isConnected) {
        best = preferredVideo;
        bestScore = this._scoreVideo(preferredVideo);
      }

      for (const video of this.videos) {
        const score = this._scoreVideo(video);
        if (score > bestScore) {
          bestScore = score;
          best = video;
        }
      }

      if (best !== this.activeVideo) {
        this.activeVideo = best;
        this.onActiveVideoChange(this.activeVideo);
        if (this.activeVideo) {
          this.onSpeedChange(Yapless.utils.roundSpeed(this.activeVideo.playbackRate), this.activeVideo);
        }
      }
    }

    _tickStats() {
      const now = Date.now();
      const rawElapsed = (now - this._lastStatsTick) / 1000;
      this._lastStatsTick = now;

      if (rawElapsed <= 0) {
        return;
      }

      const elapsed = Math.min(rawElapsed, MAX_TICK_ELAPSED_SEC);
      const video = this.activeVideo;

      if (
        video &&
        video.isConnected &&
        !video.paused &&
        !video.ended &&
        !video.seeking &&
        video.readyState >= 2
      ) {
        const rate = Number(video.playbackRate);
        if (Number.isFinite(rate) && rate > 0) {
          this._pendingWatchedSec += elapsed;
          if (rate > 1) {
            this._pendingSavedSec += elapsed * (rate - 1);
          }
        }
      }

      if (now - this._lastFlushTime >= STATS_FLUSH_INTERVAL_MS) {
        this._flushStats(false);
      }
    }

    _flushStats(force) {
      const watched = this._pendingWatchedSec;
      const saved = this._pendingSavedSec;

      if (!force && watched < 1 && saved < 0.25) {
        return;
      }
      if (watched <= 0 && saved <= 0) {
        return;
      }

      this._pendingWatchedSec = 0;
      this._pendingSavedSec = 0;
      this._lastFlushTime = Date.now();

      if (Yapless.storage && typeof Yapless.storage.addTimeSaved === "function") {
        Yapless.storage.addTimeSaved(saved, watched).catch(() => {});
      }
    }
  }

  Yapless.VideoManager = VideoManager;
})(globalThis);
