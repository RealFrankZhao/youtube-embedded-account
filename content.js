(function () {
  "use strict";

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    mode: "auto-rewrite",
    disabledSites: [],
    preserveAutoplay: false,
    showConsoleDebug: false
  });

  const SUPPORTED_HOSTS = new Set([
    "www.youtube.com",
    "youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtube-nocookie.com",
    "youtube-nocookie.com"
  ]);

  const NOCOOKIE_HOSTS = new Set([
    "www.youtube-nocookie.com",
    "youtube-nocookie.com"
  ]);

  const SAFE_PARAMETERS = new Set([
    "autoplay",
    "controls",
    "start",
    "end",
    "mute",
    "loop",
    "playlist",
    "list",
    "rel",
    "modestbranding",
    "playsinline",
    "enablejsapi",
    "origin",
    "cc_load_policy",
    "iv_load_policy",
    "fs",
    "hl"
  ]);

  const VALID_MODES = new Set(["auto-rewrite", "disabled"]);
  const DEBUG_PREFIX = "[YouTube Embed Privacy Router]";
  let settingsCache = DEFAULT_SETTINGS;
  let observer = null;

  function normalizeHostnameInput(value) {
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

  function normalizeSettings(rawSettings) {
    const raw = rawSettings && typeof rawSettings === "object" ? rawSettings : {};
    const mode = VALID_MODES.has(raw.mode) ? raw.mode : DEFAULT_SETTINGS.mode;
    const disabledSites = Array.isArray(raw.disabledSites)
      ? uniqueStrings(raw.disabledSites.map(normalizeHostnameInput))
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

  function getStorageArea() {
    if (
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.sync ||
      typeof chrome.storage.sync.get !== "function"
    ) {
      return null;
    }

    return chrome.storage.sync;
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

  function isGloballyEnabled(settings) {
    return Boolean(settings && settings.enabled === true && settings.mode === "auto-rewrite");
  }

  function isSiteDisabled(settings, hostname) {
    if (!settings || !Array.isArray(settings.disabledSites)) {
      return false;
    }

    const normalizedHostname = normalizeHostnameInput(hostname);
    return settings.disabledSites.includes(normalizedHostname);
  }

  function isSupportedYouTubeHost(hostname) {
    return SUPPORTED_HOSTS.has(String(hostname || "").toLowerCase());
  }

  function isSafeVideoId(videoId) {
    return /^[A-Za-z0-9_-]+$/.test(videoId);
  }

  function getEmbedPathSuffix(url) {
    if (!url.pathname.startsWith("/embed/")) {
      return null;
    }

    const suffix = url.pathname.slice("/embed/".length);
    const firstSegment = suffix.split("/")[0];
    if (!firstSegment || !isSafeVideoId(firstSegment)) {
      return null;
    }

    return suffix;
  }

  function getWatchVideoId(url) {
    if (url.pathname !== "/watch") {
      return null;
    }

    const videoId = url.searchParams.get("v");
    if (!videoId || !isSafeVideoId(videoId)) {
      return null;
    }

    return videoId;
  }

  function getShortUrlVideoId(url) {
    const firstSegment = url.pathname.split("/").filter(Boolean)[0];
    if (!firstSegment || !isSafeVideoId(firstSegment)) {
      return null;
    }

    return firstSegment;
  }

  function copySafeParameters(sourceUrl, targetUrl, settings) {
    sourceUrl.searchParams.forEach((value, key) => {
      if (!SAFE_PARAMETERS.has(key)) {
        return;
      }

      if (key === "autoplay" && value === "1" && !settings.preserveAutoplay) {
        return;
      }

      targetUrl.searchParams.append(key, value);
    });
  }

  function normalizeYouTubeEmbedUrl(rawUrl, baseUrl, settings) {
    if (!rawUrl) {
      return null;
    }

    const activeSettings = normalizeSettings(settings || DEFAULT_SETTINGS);
    let sourceUrl;

    try {
      sourceUrl = new URL(rawUrl, baseUrl);
    } catch (error) {
      return null;
    }

    const hostname = sourceUrl.hostname.toLowerCase();
    if (!isSupportedYouTubeHost(hostname)) {
      return null;
    }

    if (NOCOOKIE_HOSTS.has(hostname)) {
      return null;
    }

    let targetUrl = null;

    if (hostname === "youtu.be") {
      const videoId = getShortUrlVideoId(sourceUrl);
      if (!videoId) {
        return null;
      }

      targetUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
    } else {
      const embedSuffix = getEmbedPathSuffix(sourceUrl);
      if (embedSuffix) {
        targetUrl = new URL(`https://www.youtube-nocookie.com/embed/${embedSuffix}`);
      } else {
        const videoId = getWatchVideoId(sourceUrl);
        if (!videoId) {
          return null;
        }

        targetUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
      }
    }

    copySafeParameters(sourceUrl, targetUrl, activeSettings);
    return targetUrl.toString();
  }

  function debugLog(message, details) {
    if (!settingsCache.showConsoleDebug) {
      return;
    }

    try {
      if (details) {
        console.debug(DEBUG_PREFIX, message, details);
      } else {
        console.debug(DEBUG_PREFIX, message);
      }
    } catch (error) {
      // Avoid surfacing logging failures to host pages.
    }
  }

  function rewriteIframe(iframe) {
    try {
      if (!iframe || iframe.nodeType !== Node.ELEMENT_NODE || iframe.tagName !== "IFRAME") {
        return false;
      }

      if (iframe.getAttribute("data-ytpr-rewritten") === "true") {
        return false;
      }

      const originalSrc = iframe.getAttribute("src");
      if (!originalSrc) {
        return false;
      }

      const nextSrc = normalizeYouTubeEmbedUrl(
        originalSrc,
        document.baseURI || window.location.href,
        settingsCache
      );

      if (!nextSrc || nextSrc === originalSrc) {
        return false;
      }

      iframe.setAttribute("data-ytpr-original-src", originalSrc);
      iframe.setAttribute("data-ytpr-rewritten", "true");
      iframe.setAttribute("src", nextSrc);
      debugLog("Rewrote iframe", { from: originalSrc, to: nextSrc });
      return true;
    } catch (error) {
      debugLog("Skipped iframe after error");
      return false;
    }
  }

  function scanNodeForIframes(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    if (node.tagName === "IFRAME") {
      rewriteIframe(node);
      return;
    }

    if (typeof node.querySelectorAll !== "function") {
      return;
    }

    node.querySelectorAll("iframe[src]").forEach(rewriteIframe);
  }

  function scanDocument() {
    try {
      document.querySelectorAll("iframe[src]").forEach(rewriteIframe);
    } catch (error) {
      debugLog("Document scan failed");
    }
  }

  function startObserver() {
    if (observer || typeof MutationObserver === "undefined" || !document.documentElement) {
      return;
    }

    observer = new MutationObserver((mutationRecords) => {
      mutationRecords.forEach((record) => {
        record.addedNodes.forEach(scanNodeForIframes);
      });
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function initialize() {
    getSettings().then((settings) => {
      settingsCache = settings;

      if (!isGloballyEnabled(settingsCache)) {
        debugLog("Extension disabled");
        return;
      }

      if (isSiteDisabled(settingsCache, window.location.hostname)) {
        debugLog("Site disabled", { hostname: window.location.hostname });
        return;
      }

      scanDocument();
      startObserver();
    });
  }

  if (document.documentElement) {
    initialize();
  } else {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  }
})();
