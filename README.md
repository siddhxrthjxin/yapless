# Yapless — Video Speed Controller

Yapless is a Manifest V3 Chrome extension for controlling video playback speed on YouTube and HTML5 video players with customizable keyboard shortcuts, an on-video Shadow DOM overlay, site rules, and estimated time-saved statistics.

## Screenshots

### On-Video Overlay
![Yapless floating pill overlay at 1.75x](yapless-overlay-demo.png)

### Extension Popup Menu
<p align="center">
  <img src="yapless-popup-menu.png" alt="Yapless extension popup menu" width="420" />
</p>

### Settings — Playback & Presets
![Yapless Playback settings page](yapless-settings-playback.png)

### Settings — Overlay Customization
![Yapless Overlay customization settings page](yapless-settings-overlay.png)

## Features

- **Universal HTML5 & YouTube Support**: Automatically detects `<video>` elements (including open Shadow DOMs and YouTube SPA navigation) and preserves audio pitch (`preservesPitch`).
- **On-Video Overlay**: Shadow DOM pill overlay with 4 display modes (`always`, `hide-show`, `simple`, `none`), 6 screen positions, configurable opacity/background transparency, compact/normal sizing, rounded corners, and dark/light/system themes.
- **Customizable Keyboard Shortcuts & Mouse Wheel**:
  - Default shortcuts: `+` / `NumpadAdd` (increase), `-` / `NumpadSubtract` (decrease), `*` / `NumpadMultiply` (reset).
  - Interactive Shortcut Recorder in Settings with conflict detection.
  - Editable target protection (ignores shortcuts when typing in inputs, textareas, selects, or `contenteditable` elements).
  - Optional `Shift + Mouse Wheel` speed adjustment.
- **Extension Popup**: Compact 344px popup showing active video status, current site hostname/rule badge, speed readout, `Slower`/`Reset`/`Faster` controls, customizable speed presets, quick site toggle, overlay toggle, and Settings launcher.
- **Site Rules**: Switch between **Blocklist** (disable on specific domains) and **Allowlist** (enable only on specific domains), with subdomain matching.
- **Playback Controls & Persistence**: Configurable speed step, min/max bounds (`0.05×`–`32×`), default speed, optional "Remember preferred speed between videos", and custom preset pills.
- **Estimated Time Saved**: Tracks active playback time above `1×` (`elapsed * (rate - 1)`) and displays an estimated time-saved counter in Settings.

## Footprint & Performance

Yapless is built with **zero dependencies**, **zero build steps**, **zero remote fonts or scripts**, and **zero network requests**.

### Runtime Size Breakdown

| Component | Files | Raw Size | Gzipped |
| :--- | :---: | :---: | :---: |
| Content scripts (`JS` + `CSS`) | 5 | 46.1 KB | 10.5 KB |
| Shared modules (`JS`) | 4 | 21.2 KB | 5.6 KB |
| Background service worker | 1 | 1.2 KB | 0.5 KB |
| Popup UI (`HTML` + `CSS` + `JS`) | 3 | 26.4 KB | 6.4 KB |
| Settings UI (`HTML` + `CSS` + `JS`) | 3 | 52.6 KB | 10.3 KB |
| Icons (`PNG`) | 3 | 5.3 KB | 5.4 KB |
| `manifest.json` | 1 | 1.2 KB | 0.5 KB |
| **Total runtime extension** | **20** | **154.1 KB** | **39.3 KB** |
| **Injected per webpage** | **9** | **67.3 KB** | **16.2 KB** |

### Microbenchmarks

Measured locally with `perf_hooks` on Node.js `v22.18.0` (1,000-iteration warmup before timing):

| Operation | Avg. Time | Batch Timing |
| :--- | :---: | :---: |
| Cold load shared modules (4 files) | 8.71 ms | — |
| YouTube host check (`isYouTubeHost`) | 0.071 µs/op | 7.10 ms / 100,000 ops |
| Shortcut match (`matchesShortcut`) | 0.079 µs/op | 7.88 ms / 100,000 ops |
| Clamp + format speed (`clampSpeed` + `formatSpeed`) | 0.134 µs/op | 13.38 ms / 100,000 ops |
| Site rule check (`isSiteEnabled`, 4-domain blocklist) | 0.610 µs/op | 60.96 ms / 100,000 ops |
| Full settings validation (`validateSettings`) | 1.721 µs/op | 86.07 ms / 50,000 ops |

*Size totals cover runtime extension files only (excluding `README.md`, `LICENSE`, `.gitignore`, and documentation screenshots).*

## Project Structure

```text
yapless/
├── manifest.json                  # Chrome Extension Manifest V3 configuration
├── background/
│   └── service-worker.js          # Initializes defaults on install, handles OPEN_OPTIONS
├── content/
│   ├── content.js                 # Entrypoint, site enablement, runtime message handlers
│   ├── video-manager.js           # Video detection, YouTube SPA handling, rate & stats tracking
│   ├── overlay.js                 # Shadow DOM on-video speed controller overlay
│   ├── keyboard-controller.js     # Keyboard shortcut & Shift+Wheel listeners
│   └── video.css                  # Minimal content host styling
├── popup/
│   ├── popup.html                 # Extension popup markup
│   ├── popup.css                  # Popup dark/light theme styles
│   └── popup.js                   # Popup UI state & tab messaging
├── options/
│   ├── options.html               # Tabbed Settings page markup
│   ├── options.css                # Settings page dark/light theme styles
│   └── options.js                 # Settings state, shortcut recorder, site list, stats UI
├── shared/
│   ├── defaults.js                # Yapless.DEFAULTS & Yapless.STATS_DEFAULTS
│   ├── utils.js                   # Speed math, URL/site matching, settings validation
│   ├── storage.js                 # chrome.storage.local wrapper & change listener
│   └── shortcuts.js               # Key matching, binding formatting, conflict & editable checks
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Installation (Load Unpacked in Chrome)

1. Open Google Chrome (or any Chromium-based browser) and navigate to `chrome://extensions`.
2. Enable **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select the project root folder (`Yapless`, containing `manifest.json`).
5. Pin **Yapless — Video Speed Controller** from the Extensions toolbar menu for quick access.

## Accessing Settings

You can open the Settings page in any of three ways:
- Click the **Settings** gear button in the bottom-right of the extension popup.
- Click the **Settings** gear icon on the on-video overlay (when enabled in Overlay settings).
- Right-click the Yapless toolbar icon and choose **Options**.

## Privacy & Permissions

Yapless runs **100% locally** with zero remote scripts, remote fonts, analytics, or telemetry.

- **`storage`**: Stores your preferences (`settings`) and local playback statistics (`stats`) in `chrome.storage.local`.
- **`activeTab`**: Allows the popup to query the active tab's hostname and send speed/overlay control messages to the current page.
- **Content scripts (`<all_urls>`, `all_frames: true`)**: Required so Yapless can detect HTML5 `<video>` elements on any site or embedded frame where you choose to use it.

## Known Limitations

- **Restricted Browser Pages**: Chrome blocks extensions from running content scripts on `chrome://`, `chrome-extension://`, and Chrome Web Store pages. The popup will cleanly report that no video is available on these pages.
- **Closed Shadow DOMs & Cross-Origin Iframes**: While Yapless traverses open Shadow DOMs and runs in all frames, videos inside closed Shadow DOMs cannot be inspected from outside.
- **Aggressive Player Overrides**: Some custom video players may periodically reset `playbackRate` outside the initial load window.
- **Estimated Statistics**: "Time saved" is an estimate calculated from active, unpaused playback time at speeds above `1.00×`.

## Testing

1. **Syntax check all JavaScript files** (requires Node.js):
   ```powershell
   Get-ChildItem -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
   ```
2. **Manual Browser Verification**:
   - Load the unpacked extension in `chrome://extensions`.
   - Open a YouTube video and test `+`, `-`, `*`, and `Shift + Mouse Wheel`.
   - Verify the on-video overlay updates, respects position/mode/theme changes, and does not trigger shortcuts when typing in search or comment boxes.
   - Open the popup on both a video page and `chrome://extensions` to verify status reporting and preset switching.
