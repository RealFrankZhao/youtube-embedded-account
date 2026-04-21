# AGENTS.md

# Project: YouTube Embed Privacy Router

## 0. Mission

Build a Chrome Manifest V3 extension that detects embedded YouTube players on third-party web pages and rewrites them to YouTube Privacy-Enhanced Mode by changing eligible iframe URLs from:

```text
https://www.youtube.com/embed/VIDEO_ID
```

to:

```text
https://www.youtube-nocookie.com/embed/VIDEO_ID
```

This extension is a privacy-oriented embed router.

It is NOT an account switching tool.
It is NOT a Google login isolation tool.
It is NOT a YouTube Premium bypass tool.
It is NOT a cookie manipulation tool.

The product goal is:

> Reduce the chance that embedded YouTube players on third-party websites interact with the user's main Google / YouTube browsing context before the user intentionally plays or opens the video.

---

## 1. Non-Negotiable Product Boundary

The agent must obey these constraints.

### 1.1 What this extension MUST do

The extension must:

1. Detect YouTube iframe embeds inside normal web pages.
2. Rewrite supported YouTube embed URLs to `https://www.youtube-nocookie.com/embed/...`.
3. Preserve valid video IDs.
4. Preserve safe playback parameters where possible.
5. Support dynamically inserted iframes using `MutationObserver`.
6. Avoid changing normal top-level YouTube navigation.
7. Avoid modifying Google, Gmail, Search, or Chrome Profile login state.
8. Avoid touching cookies, localStorage, IndexedDB, or account tokens.
9. Provide a simple settings page for enabling/disabling core behavior.
10. Keep the implementation minimal, readable, and auditable.

### 1.2 What this extension MUST NOT do

The extension must not:

1. Attempt to log into YouTube with another Google account.
2. Attempt to split Google login state inside the same Chrome Profile.
3. Read, copy, export, inject, overwrite, or delete cookies.
4. Use `chrome.cookies`.
5. Use `declarativeNetRequest` for login or cookie manipulation.
6. Inject fake authentication headers.
7. Capture OAuth tokens.
8. Intercept passwords.
9. Open hidden Google login pages.
10. Use embedded WebViews for Google login.
11. Claim that `youtube-nocookie.com` provides complete anonymity.
12. Claim that this extension fully prevents tracking.
13. Claim that this extension gives access to another account's YouTube Premium benefits.
14. Break non-YouTube iframes.
15. Rewrite normal links unless explicitly required by a later approved feature.

If the user asks for true account separation, the correct answer is:

> Use separate Chrome Profiles or a browser/container architecture. This extension only handles embedded YouTube privacy routing.

---

## 2. Source of Truth

The implementation must follow these facts:

1. YouTube Privacy-Enhanced Mode is implemented by changing the embed domain from `youtube.com` to `youtube-nocookie.com`.
2. Privacy-Enhanced Mode is only for embedded players on websites.
3. Chrome content scripts can inspect and modify page DOM.
4. `MutationObserver` should be used to handle dynamically inserted iframe nodes.
5. `chrome.storage` should be used for extension-specific user settings.
6. The extension should target Manifest V3.

Do not invent undocumented Google login separation behavior.

---

## 3. Technical Stack

Use:

```text
Chrome Extension Manifest V3
Plain JavaScript
Plain HTML
Plain CSS
chrome.storage.sync or chrome.storage.local
MutationObserver
```

Do not use React, Next.js, Vue, Svelte, TypeScript, bundlers, or build systems for the MVP unless explicitly requested.

The MVP should be directly loadable through:

```text
chrome://extensions
→ Developer mode
→ Load unpacked
```

---

## 4. Recommended File Structure

```text
youtube-embed-privacy-router/
├── AGENTS.md
├── manifest.json
├── content.js
├── options.html
├── options.js
├── options.css
├── README.md
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

If icons are not available during development, keep icon fields out of `manifest.json` until icons exist.

---

## 5. Manifest Requirements

The extension must use Manifest V3.

Minimum manifest:

```json
{
  "manifest_version": 3,
  "name": "YouTube Embed Privacy Router",
  "version": "0.1.0",
  "description": "Rewrite embedded YouTube players to YouTube Privacy-Enhanced Mode.",
  "permissions": ["storage"],
  "host_permissions": ["<all_urls>"],
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content.js"],
      "run_at": "document_idle",
      "all_frames": true
    }
  ],
  "options_page": "options.html"
}
```

### 5.1 Permission discipline

Do not add permissions unless required.

Allowed for MVP:

```text
storage
```

Allowed host permissions:

```text
<all_urls>
```

Reason: the extension must scan arbitrary third-party pages for embedded YouTube iframes.

Forbidden for MVP:

```text
cookies
webRequest
webRequestBlocking
declarativeNetRequest
tabs
scripting
identity
nativeMessaging
```

Only add these in later versions if there is a clear feature requirement and documented reason.

---

## 6. Core Behavior

### 6.1 Input iframe patterns

The extension should handle these iframe `src` patterns:

```text
https://www.youtube.com/embed/VIDEO_ID
https://youtube.com/embed/VIDEO_ID
https://m.youtube.com/embed/VIDEO_ID
https://www.youtube.com/watch?v=VIDEO_ID
https://youtube.com/watch?v=VIDEO_ID
https://m.youtube.com/watch?v=VIDEO_ID
https://youtu.be/VIDEO_ID
```

The main target is `/embed/VIDEO_ID`.

Watch URLs and short URLs may appear in broken or custom embeds, so support them defensively.

### 6.2 Output pattern

The output should be:

```text
https://www.youtube-nocookie.com/embed/VIDEO_ID
```

Preserve path suffixes and safe parameters where possible.

### 6.3 Already converted URLs

If an iframe already uses:

```text
https://www.youtube-nocookie.com/embed/...
```

do nothing.

Never repeatedly rewrite the same iframe.

Add:

```html
data-ytpr-rewritten="true"
```

after rewriting.

Also preserve original source:

```html
data-ytpr-original-src="..."
```

---

## 7. URL Handling Rules

Use the `URL` constructor.

Do not parse URLs with fragile string splitting except for extracting path segments after the URL object is created.

### 7.1 Allowed hosts

Recognize these as YouTube-related hosts:

```text
www.youtube.com
youtube.com
m.youtube.com
youtu.be
www.youtube-nocookie.com
youtube-nocookie.com
```

### 7.2 Rewrite only iframe src

For MVP, only rewrite:

```javascript
iframe.getAttribute("src")
```

Do not rewrite:

```text
a.href
script.src
img.src
form.action
video.src
source.src
```

### 7.3 Safe parameters to preserve

Preserve these parameters when present:

```text
autoplay
controls
start
end
mute
loop
playlist
list
rel
modestbranding
playsinline
enablejsapi
origin
cc_load_policy
iv_load_policy
fs
hl
```

Do not blindly copy all parameters.

Remove or ignore unknown parameters unless there is a clear reason to keep them.

### 7.4 Special handling for loop

If `loop=1` and no `playlist` is present, keep behavior unchanged if possible, but do not invent a playlist unless the video ID is clearly known.

---

## 8. Content Script Requirements

`content.js` must:

1. Load settings from `chrome.storage`.
2. If the extension is disabled globally, do nothing.
3. If current hostname is in the disabled-site list, do nothing.
4. Scan existing iframes.
5. Rewrite eligible YouTube iframes.
6. Observe new DOM nodes with `MutationObserver`.
7. Rewrite newly added YouTube iframes.
8. Avoid excessive repeated scans.
9. Avoid throwing uncaught errors.
10. Avoid breaking the host page.

### 8.1 Required functions

Implement clear functions similar to:

```javascript
getSettings()
isGloballyEnabled(settings)
isSiteDisabled(settings, hostname)
isSupportedYouTubeHost(hostname)
normalizeYouTubeEmbedUrl(rawUrl, baseUrl)
rewriteIframe(iframe)
scanDocument()
startObserver()
```

### 8.2 MutationObserver behavior

The observer must watch:

```javascript
document.documentElement
```

with:

```javascript
{
  childList: true,
  subtree: true
}
```

For each added node:

1. If the node is an iframe, check it.
2. If the node contains nested iframes, check those.
3. Ignore text nodes and comment nodes.
4. Avoid scanning the whole document on every mutation.

### 8.3 Safety

All URL parsing must be wrapped safely.

Bad URLs should return `null`.

No function should crash the page.

---

## 9. Settings Model

Use `chrome.storage.sync` for settings unless there is a reason to keep settings local-only.

Default settings:

```json
{
  "enabled": true,
  "mode": "auto-rewrite",
  "disabledSites": [],
  "preserveAutoplay": false,
  "showConsoleDebug": false
}
```

### 9.1 Modes

MVP must support:

```text
auto-rewrite
disabled
```

Future modes:

```text
click-to-load
block-embed
```

Do not implement future modes until MVP works.

### 9.2 Setting definitions

#### enabled

Type:

```text
boolean
```

Default:

```text
true
```

Meaning:

```text
Global extension on/off switch.
```

#### mode

Type:

```text
string
```

Allowed values:

```text
auto-rewrite
disabled
```

Default:

```text
auto-rewrite
```

#### disabledSites

Type:

```text
string[]
```

Default:

```text
[]
```

Meaning:

```text
List of hostnames where the extension should not rewrite YouTube embeds.
```

Example:

```json
["example.com", "docs.example.org"]
```

#### preserveAutoplay

Type:

```text
boolean
```

Default:

```text
false
```

Meaning:

```text
If false, remove autoplay=1 during rewrite.
```

Rationale:

```text
Privacy-oriented behavior should avoid automatic YouTube loading/playback when possible.
```

#### showConsoleDebug

Type:

```text
boolean
```

Default:

```text
false
```

Meaning:

```text
If true, log rewrite decisions to console.
```

---

## 10. Options Page Requirements

The options page must be simple.

Required controls:

1. Global enable/disable checkbox.
2. Mode selector.
3. Preserve autoplay checkbox.
4. Disabled sites textarea.
5. Save button.
6. Reset to defaults button.

The options page must not require any backend server.

The options page must not collect analytics.

The options page must not transmit settings externally.

### 10.1 Disabled sites input format

Textarea format:

```text
example.com
news.example.com
docs.example.org
```

One hostname per line.

Normalize input by:

1. Trimming whitespace.
2. Removing protocol if user enters a full URL.
3. Removing path/query/hash.
4. Lowercasing hostname.
5. Removing duplicates.
6. Ignoring empty lines.

---

## 11. Privacy Rules

The extension must be privacy-first.

### 11.1 Forbidden data collection

Do not collect:

1. Browsing history.
2. Google account identity.
3. YouTube account identity.
4. Video watch history.
5. Page content.
6. Cookies.
7. Tokens.
8. User email.
9. IP address.
10. Analytics events.

### 11.2 Local-only behavior

All processing must happen locally in the browser.

No external API calls.

No telemetry.

No remote config.

No tracking pixels.

No third-party scripts.

---

## 12. Security Rules

Do not use `innerHTML` for user-controlled content.

Use:

```javascript
textContent
```

for text insertion.

Do not eval code.

Forbidden:

```javascript
eval()
new Function()
setTimeout("string")
setInterval("string")
```

Do not inject remote scripts.

Do not create hidden login windows.

Do not handle passwords.

Do not handle OAuth.

Do not read or write cookies.

---

## 13. MVP Implementation Plan

The agent should implement in this order:

### Step 1: Manifest

Create `manifest.json`.

### Step 2: Content script

Create `content.js` with:

1. Default settings.
2. URL normalization.
3. iframe rewrite.
4. initial scan.
5. MutationObserver.

### Step 3: Options page

Create:

```text
options.html
options.css
options.js
```

### Step 4: README

Create `README.md` with:

1. What the extension does.
2. What it does not do.
3. How to install locally.
4. Known limitations.
5. Privacy statement.

### Step 5: Manual testing

Test on pages containing:

1. Static YouTube embed.
2. Dynamically inserted YouTube embed.
3. Already `youtube-nocookie.com` embed.
4. Non-YouTube iframe.
5. YouTube watch URL inside iframe.
6. Disabled site.
7. Global disabled mode.

---

## 14. Acceptance Criteria

The MVP is complete only if all these pass.

### 14.1 Rewrite behavior

Given:

```html
<iframe src="https://www.youtube.com/embed/abc123"></iframe>
```

Expected:

```html
<iframe
  src="https://www.youtube-nocookie.com/embed/abc123"
  data-ytpr-rewritten="true"
  data-ytpr-original-src="https://www.youtube.com/embed/abc123">
</iframe>
```

### 14.2 Already nocookie

Given:

```html
<iframe src="https://www.youtube-nocookie.com/embed/abc123"></iframe>
```

Expected:

```text
No change.
```

### 14.3 Non-YouTube iframe

Given:

```html
<iframe src="https://player.vimeo.com/video/123"></iframe>
```

Expected:

```text
No change.
```

### 14.4 Watch URL

Given:

```html
<iframe src="https://www.youtube.com/watch?v=abc123"></iframe>
```

Expected:

```html
<iframe src="https://www.youtube-nocookie.com/embed/abc123"></iframe>
```

### 14.5 Short URL

Given:

```html
<iframe src="https://youtu.be/abc123"></iframe>
```

Expected:

```html
<iframe src="https://www.youtube-nocookie.com/embed/abc123"></iframe>
```

### 14.6 Dynamic iframe

Given:

```javascript
const iframe = document.createElement("iframe");
iframe.src = "https://www.youtube.com/embed/abc123";
document.body.appendChild(iframe);
```

Expected:

```text
The iframe is rewritten automatically.
```

### 14.7 Disabled globally

Given:

```json
{
  "enabled": false
}
```

Expected:

```text
No iframe is rewritten.
```

### 14.8 Disabled site

Given current hostname:

```text
example.com
```

and settings:

```json
{
  "disabledSites": ["example.com"]
}
```

Expected:

```text
No iframe is rewritten on example.com.
```

---

## 15. Coding Style

Use plain, boring JavaScript.

Prefer:

```javascript
const
let
function declarations
early returns
small pure functions
```

Avoid:

```text
large classes
frameworks
obfuscated code
clever one-liners
global mutable state except settings cache
```

Every major function should be readable by a non-expert.

Do not over-engineer.

---

## 16. Error Handling

Every URL normalization attempt must fail safely.

If parsing fails:

```javascript
return null;
```

If `chrome.storage` is unavailable for any reason, use default settings.

If the DOM is not ready, wait for it or run at `document_idle`.

Never throw uncaught errors from the content script.

---

## 17. Debugging

Debug logs are allowed only when:

```json
{
  "showConsoleDebug": true
}
```

Debug log prefix:

```text
[YouTube Embed Privacy Router]
```

Example:

```javascript
debugLog("Rewrote iframe", { from: oldSrc, to: newSrc });
```

Do not log full page content.

Do not log user identity.

Do not log cookies.

---

## 18. README Requirements

The README must clearly say:

```text
This extension rewrites embedded YouTube iframes to youtube-nocookie.com Privacy-Enhanced Mode.

It does not create separate Google login sessions.

It does not allow one Chrome Profile to use different Google accounts for Google and embedded YouTube.

It does not read or modify cookies.

It does not guarantee complete anonymity.
```

Include local installation steps:

```text
1. Open chrome://extensions
2. Enable Developer mode
3. Click Load unpacked
4. Select the project folder
5. Visit a page with embedded YouTube videos
```

---

## 19. Future Features

Do not implement these in MVP unless requested.

Possible future features:

### 19.1 Click-to-load mode

Replace the iframe with a local placeholder card.

Only load `youtube-nocookie.com` after user clicks.

This is stronger than auto-rewrite because it prevents automatic YouTube requests before interaction.

### 19.2 Open in dedicated Chrome Profile

This requires Native Messaging or a local helper app.

Do not fake this with browser-only code.

### 19.3 Site whitelist / blacklist UI

MVP has disabled sites.

Future version may add per-site mode controls.

### 19.4 Badge counter

Show number of rewritten embeds on current page.

Would require additional permissions and messaging.

### 19.5 Keyboard shortcut

Optional.

---

## 20. Explicitly Rejected Designs

The agent must not implement these:

### 20.1 Cookie swapper

Rejected because it is unsafe, unstable, privacy-invasive, and likely incompatible with Google login security.

### 20.2 Google account router

Rejected because Chrome extension content scripts are not account containers.

### 20.3 Hidden YouTube login iframe

Rejected because Google login should not be embedded or automated this way.

### 20.4 Request header authentication injection

Rejected because it is unsafe and not a valid YouTube login model.

### 20.5 Full traffic proxy

Rejected for MVP because it increases risk, complexity, and permissions.

---

## 21. Final Agent Instruction

When implementing this project, keep the extension narrow.

The correct product is:

```text
A local Chrome extension that rewrites embedded YouTube players to youtube-nocookie.com Privacy-Enhanced Mode.
```

The incorrect product is:

```text
A Chrome extension that separates Google and YouTube accounts inside one Chrome Profile.
```

If a requested change conflicts with the boundary above, stop and explain the conflict before coding.

Build the smallest reliable version first.
