"use strict";

importScripts("../shared/defaults.js", "../shared/utils.js", "../shared/storage.js");

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const keys = [Yapless.storage.SETTINGS_KEY, Yapless.storage.STATS_KEY];
    const existing = await chrome.storage.local.get(keys);
    const updates = {};

    if (!existing || !existing[Yapless.storage.SETTINGS_KEY]) {
      updates[Yapless.storage.SETTINGS_KEY] = Yapless.utils.validateSettings(Yapless.DEFAULTS);
    } else {
      updates[Yapless.storage.SETTINGS_KEY] = Yapless.utils.validateSettings(
        existing[Yapless.storage.SETTINGS_KEY]
      );
    }

    if (!existing || !existing[Yapless.storage.STATS_KEY]) {
      updates[Yapless.storage.STATS_KEY] = { ...Yapless.STATS_DEFAULTS };
    }

    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }
  } catch (err) {
    console.error("[Yapless] Failed to initialize storage on install:", err);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") {
    return false;
  }
  if (message.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }
  return false;
});
