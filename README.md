<div align="center">
  <img src="src/assets/playora-logo.webp" alt="Playora PC Logo" width="88" />
  <h1>Playora PC</h1>
  <p>
    <strong>Dedicated Windows &amp; Linux desktop streaming app with Hotstar-style navigation, Apple TV+ style info pages, smart source ranking, and a unified inbuilt <code>mpv</code> player.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/version-1.2.0-white?style=flat-square" alt="Version 1.2.0" />
    <img src="https://img.shields.io/badge/Tauri-2.x-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Rust-1.92%2B-000000?style=flat-square&logo=rust&logoColor=white" alt="Rust" />
    <img src="https://img.shields.io/badge/Platforms-Linux%20%7C%20Windows-34D399?style=flat-square" alt="Platforms" />
  </p>
  <p>
    Looking for the mobile Android version? See <a href="https://github.com/AsifXdroid/Playora-App"><strong>AsifXdroid/Playora-App</strong></a>.
  </p>
</div>

---

## Overview

**Playora PC** is the desktop-only companion split from Playora `v1.2.0` (`playora-core`). It drops the Android/WebGL mobile stack in favor of a fast, widescreen minimal-dark UI and a hardware-accelerated **inbuilt `mpv` player** tailored for **Linux (Wayland & X11)** and **Windows**.

## Key Features

### Navigation & Desktop UI
- **Hotstar PC-style Rail (`Sidebar.tsx`):** Fixed slim `72px` edge icon rail that expands on hover as a dark gradient overlay with zero layout shift. Content bleeds edge-to-edge behind it.
- **Global Quick Search (`Ctrl+K` / `Cmd+K`):** Keyboard-navigable search modal (`↑`/`↓`/`Enter`/`Esc`) with instant access from any screen.
- **Home Hero & Classifications (`HomeScreen.tsx`):**
  - Full-bleed layered hero carousel (ambient blurred color wash + right-anchored sharp artwork feathered smoothly into the left stage).
  - Automatically skips `[CAM]` / `[TS]` titles, strips raw bracket tags into clean metadata chips, deduplicates **Continue Watching** by normalized title, and separates **Trending Now**, **Movies**, **Series**, and **Anime** shelves.
- **Apple TV+ Style Info Page (`DetailScreen.tsx`):**
  - Full-bleed layered backdrop stage behind the left rail, crisp metadata/rating/tagline/credits, commanding `Play` / `Watchlist` (`+` → `✓` morph) / `External mpv` / `Download` / `Sources` actions, and 16:9 episode cards with batch download support.

### Smart Source Classification (`v1.2.0` Core)
- **`smartPick.ts`:** Cross-provider ranking prioritizing Hindi audio, quality (`4K`/`1080p`/`720p`), comfortable file sizes (`1.5–5 GB`), healthy torrent seeders, and caption availability. Automatically hides MovieBox `[Preview]` clips and excludes HLS/DASH manifests from downloads.
- **`SourceFolding.tsx`:** Pins the cross-provider **Best** release at the top, keeps every provider visible (`checking` / `found` / `none`) with frozen ordering while loading, folds past the top 6 options (`Show all N`), and tucks files over `8 GB` under `Show larger files`.
- **`isSeriesMedia()`:** Canonical movie/series/anime classification used consistently across Detail, Play, and Download flows.
- **In-App Torrent Streaming:** Powered by `librqbit` (`src-tauri/src/torrent_stream.rs`) with background peer discovery via the floating torrent pill and sequential piece prioritization.

### Unified Inbuilt `mpv` PC Player
- **Linux (`src-tauri/src/mpv_embed.rs`):** Loads `libmpv.so.2` at runtime onto a `gtk::GLArea` beneath a transparent WebKitGTK overlay (`Wayland` & `X11`) so React controls float directly over hardware-accelerated video.
- **Windows (`src-tauri/src/mpv_win.rs`):** Launches the bundled `mpv.exe` (`--hwdec=d3d11va-copy`) and drives it from the same React overlay over named-pipe JSON IPC (`\\.\pipe\playora-mpv-<pid>`).
- **Fallback:** Lightweight HTML5 `<video>` fallback in `PcPlayerOverlay.tsx` when `mpv` / `libmpv` is unavailable.
- **Controls:** Audio & Subtitle track pickers, Playback Speed (`0.5×–2×`), Aspect (`Fit` / `Zoom` / `Stretch`), Picture tuning (`Brightness` / `Contrast` / `Saturation` + Reset), Volume boost (up to `150%`), center seek/status HUD, OS Fullscreen, and auto-saved watch progress every 5 seconds and on close.

---

## Architecture

```mermaid
flowchart LR
    UI["React 19 + Tailwind v4<br/>(Hotstar Rail + Apple TV+ Info)"] -->|"Tauri Commands / Events"| Core["Rust Backend<br/>(src-tauri + playora-core)"]
    Core -->|"HTTP Range / Proxy"| Proxy["LocalStreamProxy (127.0.0.1)"]
    Proxy -->|"Linux In-Window"| LibMpv["gtk::GLArea + libmpv.so.2<br/>(mpv_embed.rs)"]
    Proxy -->|"Windows Named-Pipe IPC"| WinMpv["mpv.exe d3d11va-copy<br/>(mpv_win.rs)"]
    Core -->|"Fallback / External"| Fallback["HTML5 &lt;video&gt; / External mpv / VLC"]
    Core -->|"Magnet Streams"| Torrent["librqbit Engine"]
```

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Open global search |
| `Space` / `K` | Play / Pause |
| `←` / `→` | Seek backward / forward (`10s`) |
| `↑` / `↓` | Volume up / down (up to `150%`) |
| `M` | Mute / Unmute |
| `F` | Toggle fullscreen |
| `S` | Toggle subtitles |
| `A` | Cycle aspect ratio (`Fit` / `Zoom` / `Stretch`) |
| `N` / `P` | Next / Previous episode |
| `Esc` | Close popover, exit fullscreen, or close player |

---

## Development & Building

### Prerequisites
- **Node.js** 20+ & **npm**
- **Rust** toolchain (`1.92.0+` recommended)
- **Linux dependencies:**
  - Arch / CachyOS: `webkit2gtk-4.1`, `gtk3`, `mpv` (provides `libmpv.so.2`), `ffmpeg`
  - Ubuntu / Debian: `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `mpv`, `libmpv1`, `ffmpeg`
- **Windows:** MSVC Build Tools + WebView2 (bundled `mpv.exe` and `ffmpeg.exe` are staged automatically in CI via `.github/workflows/desktop-release.yml`)

### Commands

```bash
# Install dependencies
npm install

# Run desktop app in development
npm run tauri dev

# Frontend typecheck + production bundle
npm run build

# Rust core tests (212 unit tests)
cd playora-core && cargo test

# Desktop backend check
cd src-tauri && cargo check

# Production desktop binary / bundles (AppImage / NSIS .exe)
npm run tauri build
```

### Linux Local Binary Install

```bash
npm run tauri build -- --no-bundle
install -m 755 src-tauri/target/release/moviebox-ui ~/.local/bin/playora-pc
```

---

## Project Structure

```text
Playora-Pc/
├── src/
│   ├── App.tsx                         # PC app shell, routing, prefetch, torrent pill
│   ├── api/moviebox.ts                 # Tauri IPC bindings
│   ├── components/                     # Shared PosterArt, WatchlistMorphButton, TorrentStatusWidgets
│   ├── utils/                          # posterTint.ts, perfMode.ts
│   └── pc/
│       ├── types.ts                    # Types, isSeriesMedia, title cleaning/dedupe helpers
│       ├── smartPick.ts                # v1.2.0 cross-provider source scorer & preview filter
│       ├── components/
│       │   ├── Sidebar.tsx             # Hotstar-style slim hover-expand navigation rail
│       │   ├── CommandSearchModal.tsx  # Ctrl+K search modal
│       │   ├── SourceFolding.tsx       # Provider-grouped source list with pinned Best
│       │   ├── PcPosterCard.tsx        # Hover poster card with prefetch hooks
│       │   └── PcPlayerOverlay.tsx     # Unified Linux/Windows inbuilt mpv UI + HTML5 fallback
│       └── screens/
│           ├── HomeScreen.tsx          # Hero carousel + deduplicated Continue Watching + rows
│           ├── BrowseScreen.tsx        # Filterable multi-column catalog
│           ├── DetailScreen.tsx        # Apple TV+ style full-bleed info page
│           ├── LibraryAndDownloads.tsx # Saved / History / Downloads & local files
│           └── SettingsScreen.tsx      # Player, sources, addons & router health
├── src-tauri/
│   ├── src/lib.rs                      # Tauri commands & platform player routing
│   ├── src/mpv_embed.rs                # Linux in-window libmpv + gtk::GLArea host
│   ├── src/mpv_win.rs                  # Windows mpv.exe + named-pipe JSON IPC host
│   ├── src/stream_proxy.rs             # Local Range HTTP proxy & subtitle helper
│   └── src/torrent_stream.rs           # librqbit sequential torrent server
├── playora-core/                       # Core Rust library (providers, matcher, cache, history)
└── .github/workflows/desktop-release.yml
```

---

## License

See [src/assets/apache-2.0.txt](src/assets/apache-2.0.txt) and bundled `mpv` / `ffmpeg` notices staged by CI for third-party licence details.
