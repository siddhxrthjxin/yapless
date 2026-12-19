(function (global) {
  "use strict";

  const Yapless = (global.Yapless = global.Yapless || {});

  const SETTINGS_KEY = "settings";
  const STATS_KEY = "stats";

  function storageGet(key) {
    return new Promise((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        resolve({});
        return;
      }
      try {
        const result = chrome.storage.local.get(key, (items) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(items || {});
        });
        if (result && typeof result.then === "function") {
          result.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function storageSet(obj) {
    return new Promise((resolve, reject) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        resolve();
        return;
      }
      try {
        const result = chrome.storage.local.set(obj, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve();
        });
        if (result && typeof result.then === "function") {
          result.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function mergeSettings(current, partial) {
    const patch = partial && typeof partial === "object" ? partial : {};
    return {
      ...current,
      ...patch,
      overlay: {
        ...(current.overlay || {}),
        ...(patch.overlay && typeof patch.overlay === "object" ? patch.overlay : {})
      },
      shortcuts: {
        ...(current.shortcuts || {}),
        ...(patch.shortcuts && typeof patch.shortcuts === "object" ? patch.shortcuts : {})
      }
    };
  }

  async function getSettings() {
    const items = await storageGet(SETTINGS_KEY);
    return Yapless.utils.validateSettings(items[SETTINGS_KEY]);
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const merged = Yapless.utils.validateSettings(mergeSettings(current, partial));
    await storageSet({ [SETTINGS_KEY]: merged });
    return merged;
  }

  async function resetSettings() {
    const defaults = Yapless.utils.validateSettings(Yapless.DEFAULTS);
    await storageSet({ [SETTINGS_KEY]: defaults });
    return defaults;
  }

  function sanitizeStats(raw) {
    const d = Yapless.STATS_DEFAULTS;
    const src = raw && typeof raw === "object" ? raw : {};
    const timeSavedSeconds = Number(src.timeSavedSeconds);
    const totalWatchedSeconds = Number(src.totalWatchedSeconds);
    return {
      timeSavedSeconds: Number.isFinite(timeSavedSeconds) && timeSavedSeconds >= 0 ? timeSavedSeconds : d.timeSavedSeconds,
      totalWatchedSeconds:
        Number.isFinite(totalWatchedSeconds) && totalWatchedSeconds >= 0 ? totalWatchedSeconds : d.totalWatchedSeconds
    };
  }

  async function getStats() {
    const items = await storageGet(STATS_KEY);
    return sanitizeStats(items[STATS_KEY]);
  }

  async function addTimeSaved(savedSec, watchedSec) {
    const savedDelta = Number(savedSec);
    const watchedDelta = Number(watchedSec);
    const safeSaved = Number.isFinite(savedDelta) && savedDelta > 0 ? savedDelta : 0;
    const safeWatched = Number.isFinite(watchedDelta) && watchedDelta > 0 ? watchedDelta : 0;
    const current = await getStats();
    const updated = {
      timeSavedSeconds: current.timeSavedSeconds + safeSaved,
      totalWatchedSeconds: current.totalWatchedSeconds + safeWatched
    };
    await storageSet({ [STATS_KEY]: updated });
    return updated;
  }

  async function resetStats() {
    const fresh = { ...Yapless.STATS_DEFAULTS };
    await storageSet({ [STATS_KEY]: fresh });
    return fresh;
  }

  function onChanged(callback) {
    if (
      typeof callback !== "function" ||
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.onChanged
    ) {
      return () => {};
    }
    const listener = (changes, areaName) => {
      if (areaName !== "local" || !changes) {
        return;
      }
      if (!changes[SETTINGS_KEY] && !changes[STATS_KEY]) {
        return;
      }
      const payload = { changes };
      if (changes[SETTINGS_KEY]) {
        payload.settings = Yapless.utils.validateSettings(changes[SETTINGS_KEY].newValue);
      }
      if (changes[STATS_KEY]) {
        payload.stats = sanitizeStats(changes[STATS_KEY].newValue);
      }
      callback(payload);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }

  Yapless.storage = {
    SETTINGS_KEY,
    STATS_KEY,
    getSettings,
    saveSettings,
    resetSettings,
    getStats,
    addTimeSaved,
    resetStats,
    onChanged
  };
})(globalThis);
