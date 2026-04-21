# YouTube Embed Privacy Router

A small Chrome Manifest V3 extension that rewrites embedded YouTube players to YouTube Privacy-Enhanced Mode.

When a third-party page embeds a YouTube iframe, the extension changes eligible iframe URLs from:

```text
https://www.youtube.com/embed/VIDEO_ID
```

to:

```text
https://www.youtube-nocookie.com/embed/VIDEO_ID
```

The goal is narrow: reduce the chance that embedded YouTube players interact with your main Google or YouTube browsing context before you intentionally play or open the video.

## Features

- Rewrites supported YouTube iframe embeds to `www.youtube-nocookie.com`.
- Supports static embeds already on the page.
- Supports dynamically inserted embeds with `MutationObserver`.
- Handles defensive iframe cases such as YouTube watch URLs and `youtu.be` short URLs.
- Preserves a small allowlist of playback parameters.
- Removes `autoplay=1` by default.
- Provides an options page for global enable, mode, autoplay handling, debug logging, and disabled sites.
- Runs locally in the browser with no backend service.

## What This Extension Does Not Do

This extension does not create separate Google login sessions.

It does not allow one Chrome Profile to use different Google accounts for Google and embedded YouTube.

It does not read, write, copy, export, delete, or modify cookies.

It does not bypass YouTube Premium.

It does not guarantee complete anonymity.

For true account separation, use separate Chrome Profiles or a browser/container architecture.

## Installation

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select this project folder:

```text
/Users/frankzhao/CODEX/YouTube Embedded Account
```

5. Visit a page with embedded YouTube videos.

## Options

Open the extension options page from Chrome's extension details screen.

Available settings:

- Enable extension: global on/off switch.
- Mode: `Auto rewrite` or `Disabled`.
- Preserve autoplay parameter: keeps `autoplay=1` when rewriting if enabled.
- Show console debug logs: logs rewrite decisions in the page console.
- Disabled sites: hostnames where the extension should not rewrite embeds.

Disabled sites should be entered one hostname per line:

```text
example.com
news.example.com
docs.example.org
```

Full URLs are normalized to hostnames, so `https://example.com/path` becomes `example.com`.

## Supported Iframe URL Patterns

The extension rewrites iframe `src` values for these patterns:

```text
https://www.youtube.com/embed/VIDEO_ID
https://youtube.com/embed/VIDEO_ID
https://m.youtube.com/embed/VIDEO_ID
https://www.youtube.com/watch?v=VIDEO_ID
https://youtube.com/watch?v=VIDEO_ID
https://m.youtube.com/watch?v=VIDEO_ID
https://youtu.be/VIDEO_ID
```

Already rewritten `youtube-nocookie.com` embeds are left unchanged.

## Permissions

The extension uses:

```json
{
  "permissions": ["storage"],
  "host_permissions": ["<all_urls>"]
}
```

`storage` is used for extension settings.

`<all_urls>` is used so the content script can scan arbitrary third-party pages for embedded YouTube iframes.

The extension does not request cookie, identity, webRequest, tabs, scripting, or native messaging permissions.

## Privacy

All processing happens locally in the browser.

The extension does not collect:

- Browsing history.
- Google account identity.
- YouTube account identity.
- Video watch history.
- Page content.
- Cookies.
- Tokens.
- Email addresses.
- IP addresses.
- Analytics or telemetry events.

## Project Structure

```text
.
├── AGENTS.md
├── README.md
├── content.js
├── manifest.json
├── options.css
├── options.html
├── options.js
└── icons/
    ├── icon-source.png
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Development Checks

Basic local checks:

```sh
node --check content.js
node --check options.js
node -e "JSON.parse(require('fs').readFileSync('manifest.json', 'utf8')); console.log('manifest ok')"
```

Manual browser checks:

- Static YouTube embed is rewritten.
- Dynamically inserted YouTube iframe is rewritten.
- Existing `youtube-nocookie.com` iframe is not changed.
- Non-YouTube iframe is not changed.
- YouTube watch URL inside an iframe is rewritten.
- Disabled global mode prevents rewrites.
- Disabled site list prevents rewrites on matching hostnames.

## Known Limitations

- The MVP only rewrites iframe `src` values.
- It does not rewrite normal links, scripts, images, forms, video tags, or top-level navigation.
- It does not block every possible YouTube network request on a page.
- YouTube Privacy-Enhanced Mode is not a complete anonymity system.
