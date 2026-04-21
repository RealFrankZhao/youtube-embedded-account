(function () {
  "use strict";

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    mode: "auto-rewrite",
    disabledSites: [],
    preserveAutoplay: false,
    showConsoleDebug: false
  });

  const VALID_MODES = new Set(["auto-rewrite", "disabled"]);
  const statusTimers = new WeakMap();

  function getStorageArea() {
    if (
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.sync ||
      typeof chrome.storage.sync.get !== "function" ||
      typeof chrome.storage.sync.set !== "function"
    ) {
      return null;
    }

    return chrome.storage.sync;
  }

  function normalizeHostname(value) {
    if (typeof value !== "string") {
      return "";
    }

    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      return "";
    }

    try {
      const hasProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
      const url = new URL(hasProtocol ? trimmed : `https://${trimmed}`);
      return url.hostname.replace(/\.$/, "");
    } catch (error) {
      return "";
    }
  }

  function uniqueStrings(values) {
    return Array.from(new Set(values.filter(Boolean)));
  }

  function parseDisabledSites(input) {
    return uniqueStrings(String(input || "").split(/\r?\n/).map(normalizeHostname));
  }

  function normalizeSettings(rawSettings) {
    const raw = rawSettings && typeof rawSettings === "object" ? rawSettings : {};
    const mode = VALID_MODES.has(raw.mode) ? raw.mode : DEFAULT_SETTINGS.mode;
    const disabledSites = Array.isArray(raw.disabledSites)
      ? uniqueStrings(raw.disabledSites.map(normalizeHostname))
      : DEFAULT_SETTINGS.disabledSites;

    return {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_SETTINGS.enabled,
      mode,
      disabledSites,
      preserveAutoplay:
        typeof raw.preserveAutoplay === "boolean"
          ? raw.preserveAutoplay
          : DEFAULT_SETTINGS.preserveAutoplay,
      showConsoleDebug:
        typeof raw.showConsoleDebug === "boolean"
          ? raw.showConsoleDebug
          : DEFAULT_SETTINGS.showConsoleDebug
    };
  }

  function getSettings() {
    const storageArea = getStorageArea();
    if (!storageArea) {
      return Promise.resolve(DEFAULT_SETTINGS);
    }

    return new Promise((resolve) => {
      try {
        storageArea.get(DEFAULT_SETTINGS, (items) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(DEFAULT_SETTINGS);
            return;
          }

          resolve(normalizeSettings(items));
        });
      } catch (error) {
        resolve(DEFAULT_SETTINGS);
      }
    });
  }

  function setSettings(settings) {
    const storageArea = getStorageArea();
    if (!storageArea) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      try {
        storageArea.set(settings, () => {
          resolve(!(chrome.runtime && chrome.runtime.lastError));
        });
      } catch (error) {
        resolve(false);
      }
    });
  }

  function getElements() {
    return {
      form: document.getElementById("settings-form"),
      enabled: document.getElementById("enabled"),
      mode: document.getElementById("mode"),
      preserveAutoplay: document.getElementById("preserve-autoplay"),
      showConsoleDebug: document.getElementById("show-console-debug"),
      disabledSites: document.getElementById("disabled-sites"),
      resetDefaults: document.getElementById("reset-defaults"),
      status: document.getElementById("status")
    };
  }

  function fillForm(elements, settings) {
    elements.enabled.checked = settings.enabled;
    elements.mode.value = settings.mode;
    elements.preserveAutoplay.checked = settings.preserveAutoplay;
    elements.showConsoleDebug.checked = settings.showConsoleDebug;
    elements.disabledSites.value = settings.disabledSites.join("\n");
  }

  function readForm(elements) {
    return {
      enabled: elements.enabled.checked,
      mode: VALID_MODES.has(elements.mode.value) ? elements.mode.value : DEFAULT_SETTINGS.mode,
      disabledSites: parseDisabledSites(elements.disabledSites.value),
      preserveAutoplay: elements.preserveAutoplay.checked,
      showConsoleDebug: elements.showConsoleDebug.checked
    };
  }

  function showStatus(elements, message) {
    elements.status.textContent = message;

    const existingTimer = statusTimers.get(elements.status);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      elements.status.textContent = "";
      statusTimers.delete(elements.status);
    }, 2400);
    statusTimers.set(elements.status, timer);
  }

  function bindEvents(elements) {
    elements.form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const settings = readForm(elements);
      const saved = await setSettings(settings);
      fillForm(elements, settings);
      showStatus(elements, saved ? "Settings saved." : "Settings could not be saved.");
    });

    elements.resetDefaults.addEventListener("click", async () => {
      const settings = normalizeSettings(DEFAULT_SETTINGS);
      const saved = await setSettings(settings);
      fillForm(elements, settings);
      showStatus(elements, saved ? "Defaults restored." : "Defaults could not be saved.");
    });
  }

  async function initialize() {
    const elements = getElements();
    const settings = await getSettings();
    fillForm(elements, settings);
    bindEvents(elements);
  }

  document.addEventListener("DOMContentLoaded", initialize, { once: true });
})();
