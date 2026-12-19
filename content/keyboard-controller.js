(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  class KeyboardController {
    constructor(options = {}) {
      this.settings = options.settings || Yapless.DEFAULTS;
      this.hasActiveVideo = typeof options.hasActiveVideo === "function" ? options.hasActiveVideo : () => false;
      this.onIncrease = typeof options.onIncrease === "function" ? options.onIncrease : () => {};
      this.onDecrease = typeof options.onDecrease === "function" ? options.onDecrease : () => {};
      this.onReset = typeof options.onReset === "function" ? options.onReset : () => {};

      this.attached = false;
      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onWheel = this._handleWheel.bind(this);
    }

    init() {
      if (this.attached) {
        return;
      }
      this.attached = true;
      window.addEventListener("keydown", this._onKeyDown, { capture: true });
      window.addEventListener("wheel", this._onWheel, { capture: true, passive: false });
    }

    destroy() {
      if (!this.attached) {
        return;
      }
      this.attached = false;
      window.removeEventListener("keydown", this._onKeyDown, { capture: true });
      window.removeEventListener("wheel", this._onWheel, { capture: true });
    }

    updateSettings(newSettings) {
      this.settings = newSettings || Yapless.DEFAULTS;
    }

    _handleKeyDown(event) {
      if (!event || event.defaultPrevented || event.isComposing) {
        return;
      }
      if (Yapless.shortcuts.isEditableTarget(event)) {
        return;
      }
      if (!this.hasActiveVideo()) {
        return;
      }

      const shortcuts = (this.settings && this.settings.shortcuts) || Yapless.DEFAULTS.shortcuts;

      if (Yapless.shortcuts.matchesShortcut(event, shortcuts.increase)) {
        event.preventDefault();
        event.stopPropagation();
        this.onIncrease();
        return;
      }

      if (Yapless.shortcuts.matchesShortcut(event, shortcuts.decrease)) {
        event.preventDefault();
        event.stopPropagation();
        this.onDecrease();
        return;
      }

      if (Yapless.shortcuts.matchesShortcut(event, shortcuts.reset)) {
        event.preventDefault();
        event.stopPropagation();
        this.onReset();
      }
    }

    _handleWheel(event) {
      if (!event || !event.shiftKey) {
        return;
      }
      if (!this.settings || !this.settings.shiftWheelEnabled) {
        return;
      }
      if (Yapless.shortcuts.isEditableTarget(event)) {
        return;
      }
      if (!this.hasActiveVideo()) {
        return;
      }

      if (event.deltaY === 0) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (event.deltaY < 0) {
        this.onIncrease();
      } else {
        this.onDecrease();
      }
    }
  }

  Yapless.KeyboardController = KeyboardController;
})(globalThis);
