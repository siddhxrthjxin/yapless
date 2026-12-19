(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  const MODIFIER_KEYS = new Set([
    "Shift",
    "Control",
    "Alt",
    "Meta",
    "CapsLock",
    "NumLock",
    "ScrollLock",
    "Fn",
    "FnLock"
  ]);

  const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
  const EDITABLE_ROLES = new Set(["textbox", "searchbox", "combobox"]);

  function isSymbolKey(key) {
    return typeof key === "string" && key.length === 1 && !/^[a-zA-Z0-9]$/.test(key);
  }

  function modifiersMatch(event, binding, ignoreShift) {
    if (Boolean(event.ctrlKey) !== Boolean(binding.ctrlKey)) {
      return false;
    }
    if (Boolean(event.altKey) !== Boolean(binding.altKey)) {
      return false;
    }
    if (Boolean(event.metaKey) !== Boolean(binding.metaKey)) {
      return false;
    }
    if (!ignoreShift && Boolean(event.shiftKey) !== Boolean(binding.shiftKey)) {
      return false;
    }
    return true;
  }

  function matchesShortcut(event, binding) {
    if (!event || !binding) {
      return false;
    }

    if (!modifiersMatch(event, binding, true)) {
      return false;
    }

    const eventCode = typeof event.code === "string" ? event.code : "";
    const eventKey = typeof event.key === "string" ? event.key : "";

    if (Array.isArray(binding.alsoCodes) && eventCode && binding.alsoCodes.includes(eventCode)) {
      if (!event.shiftKey || Boolean(event.shiftKey) === Boolean(binding.shiftKey)) {
        return true;
      }
    }

    if (isSymbolKey(binding.key) && eventKey === binding.key) {
      return true;
    }

    if (binding.code && eventCode === binding.code) {
      return Boolean(event.shiftKey) === Boolean(binding.shiftKey);
    }

    if (binding.key && eventKey && eventKey.toLowerCase() === binding.key.toLowerCase()) {
      return Boolean(event.shiftKey) === Boolean(binding.shiftKey);
    }

    return false;
  }

  function inferAlsoCodes(code, key, hasModifiers) {
    if (hasModifiers) {
      return [];
    }
    if (key === "+" && code !== "NumpadAdd") {
      return ["NumpadAdd"];
    }
    if (key === "-" && code !== "NumpadSubtract") {
      return ["NumpadSubtract"];
    }
    if (key === "*" && code !== "NumpadMultiply") {
      return ["NumpadMultiply"];
    }
    return [];
  }

  function eventToBinding(event) {
    if (!event || typeof event.key !== "string" || MODIFIER_KEYS.has(event.key)) {
      return null;
    }
    const ctrlKey = Boolean(event.ctrlKey);
    const altKey = Boolean(event.altKey);
    const metaKey = Boolean(event.metaKey);
    const shiftKey = Boolean(event.shiftKey);
    const code = typeof event.code === "string" ? event.code : "";
    const hasNonShiftMod = ctrlKey || altKey || metaKey;

    return {
      key: event.key,
      code,
      shiftKey,
      altKey,
      ctrlKey,
      metaKey,
      alsoCodes: inferAlsoCodes(code, event.key, hasNonShiftMod)
    };
  }

  function formatKeyLabel(binding) {
    const key = binding.key || "";
    if (key === " ") {
      return "Space";
    }
    if (key.length === 1) {
      return /^[a-z]$/.test(key) ? key.toUpperCase() : key;
    }
    return key;
  }

  function formatShortcut(binding) {
    if (!binding || (!binding.key && !binding.code)) {
      return "Unassigned";
    }
    const parts = [];
    if (binding.ctrlKey) parts.push("Ctrl");
    if (binding.altKey) parts.push("Alt");
    if (binding.metaKey) parts.push("Meta");

    const symbolWithoutShiftLabel =
      isSymbolKey(binding.key) && !binding.ctrlKey && !binding.altKey && !binding.metaKey;
    if (binding.shiftKey && !symbolWithoutShiftLabel) {
      parts.push("Shift");
    }

    parts.push(formatKeyLabel(binding));
    return parts.join(" + ");
  }

  function bindingsConflict(a, b) {
    if (!a || !b) {
      return false;
    }
    if (
      Boolean(a.ctrlKey) !== Boolean(b.ctrlKey) ||
      Boolean(a.altKey) !== Boolean(b.altKey) ||
      Boolean(a.metaKey) !== Boolean(b.metaKey)
    ) {
      return false;
    }

    if (isSymbolKey(a.key) && a.key === b.key) {
      return true;
    }

    if (Boolean(a.shiftKey) === Boolean(b.shiftKey)) {
      if (a.code && b.code && a.code === b.code) {
        return true;
      }
      if (a.key && b.key && a.key.toLowerCase() === b.key.toLowerCase()) {
        return true;
      }
    }

    if (Array.isArray(a.alsoCodes) && b.code && a.alsoCodes.includes(b.code) && !b.shiftKey) {
      return true;
    }
    if (Array.isArray(b.alsoCodes) && a.code && b.alsoCodes.includes(a.code) && !a.shiftKey) {
      return true;
    }

    return false;
  }

  function findConflict(shortcuts, actionKey, candidateBinding) {
    if (!shortcuts || !candidateBinding) {
      return null;
    }
    const keys = Object.keys(shortcuts);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === actionKey) {
        continue;
      }
      if (bindingsConflict(shortcuts[k], candidateBinding)) {
        return k;
      }
    }
    return null;
  }

  function isElementEditable(el) {
    if (!el || typeof el !== "object") {
      return false;
    }
    const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
    if (EDITABLE_TAGS.has(tag)) {
      return true;
    }
    if (el.isContentEditable === true) {
      return true;
    }
    if (typeof el.getAttribute === "function") {
      const ce = el.getAttribute("contenteditable");
      if (ce === "" || ce === "true" || ce === "plaintext-only") {
        return true;
      }
      const role = el.getAttribute("role");
      if (role && EDITABLE_ROLES.has(role.toLowerCase())) {
        return true;
      }
    }
    return false;
  }

  function isEditableTarget(event) {
    if (!event) {
      return false;
    }
    if (typeof event.composedPath === "function") {
      const path = event.composedPath();
      if (Array.isArray(path)) {
        for (let i = 0; i < path.length; i++) {
          if (isElementEditable(path[i])) {
            return true;
          }
        }
      }
    }
    return isElementEditable(event.target);
  }

  Yapless.shortcuts = {
    matchesShortcut,
    eventToBinding,
    formatShortcut,
    findConflict,
    isEditableTarget
  };
})(globalThis);
