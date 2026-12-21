# Desktop Alpha

## Why Electron

Both Tauri and Electron can host Vite and Babylon.js, restrict file access and build on native x64 and ARM64 runners for Windows, macOS and Linux. Tauri offers a smaller shell but here would require platform WebView testing and either a packaged Node sidecar per architecture or a Rust port of the filesystem and MCP services. Electron costs more disk and memory. It keeps Chromium, Node and the existing HTTP/WebSocket handlers together. Vite is a build tool only in installed packages. Native build tools stay in devDependencies.

Electron opens a sandboxed, context-isolated window. The preload only reports unsaved changes. Project commands validate paths and revisions. The Chromium file picker handles imports and the download dialog handles supported blob downloads. Game exports use fixed subdirectories. External navigation and new windows are denied. The desktop HTTP server binds IPv4 loopback only, with origin checks and a per-run window key in installed builds. A separate local key authorizes stdio commands. Closing the last window stops live access. Local agents running as your OS user have access to your files. Treat them as trusted.

## Install and remove

Use the OS and CPU in the asset name. x64 means Intel/AMD 64-bit, arm64 includes Apple Silicon. Check the SHA-256 using Get-FileHash on Windows, shasum -a 256 on macOS or sha256sum on Linux. Review the publisher and source. Unsigned Alpha downloads may trigger SmartScreen or Gatekeeper. Do not disable OS protections.

| Target hosts, each x64 and arm64 | Install and launch | Remove |
|---|---|---|
| Windows 11 | Run EXE for your user and start PoseFuse from Start, or extract the entire ZIP and open PoseFuse.exe | Installed apps → PoseFuse → Uninstall, or remove the extracted folder |
| macOS 15 | Open DMG or unzip, copy PoseFuse.app to Applications and open it | Quit and move PoseFuse.app to Trash |
| Linux desktop, Ubuntu 24.04 target | chmod +x the AppImage and execute it, or run sudo apt install ./FILE.deb and start posefuse | Remove the AppImage or sudo apt remove posefuse-studio |

AppImage may require FUSE. Use the DEB if your distribution restricts sandboxed AppImages. RPM is deferred pending installation tests. This table describes packaging targets, not a tested OS compatibility matrix.

## Data and recovery

Windows stores data under %APPDATA%/PoseFuse, macOS under ~/Library/Application Support/PoseFuse, Linux under $XDG_CONFIG_HOME/PoseFuse (normally ~/.config/PoseFuse). Portable ZIP uses this same profile. Workspace/projects contains editable projects. Workspace/game contains animations, models, exports and imports. Source builds use the checkout for these two directories. Browser settings and recovery storage live in the local profile. Do not share it or its live key.

Close the application and copy the profile before upgrades or removal. Open a project or a timestamped .bak with Open, check it and save a new copy. To recover from profile corruption, retain the original profile under another name, launch once and restore only your projects and game data while closed. Remove the profile separately only if you intend to erase all local settings and data.

## Maintainers

Use the Node version in the workflow and a clean checkout. Follow README for tests. Run npm run build then npm run pack on each matching architecture. Packaging uses electron-builder with publishing disabled. Do not pass cross-architecture flags. Use a fresh release directory per version and signing mode. npm run checksums writes release/SHA256SUMS.txt. Linux CI uses the builder's architecture-specific FPM binary.

The package.json version drives display, MCP and artifact names. Update the lock and RELEASE.md heading with each bump. RELEASE.md is the draft body and changelog. Inspect .github/RELEASE_TEMPLATE.md before publishing. Pull requests and main/master pushes run Windows checks. Actions → PoseFuse Alpha → Run workflow builds all six packages without signing or releasing. Use the Actions artifacts to test each OS. Before publishing, review a protected tag matching v plus the exact version, for example v0.1.0-alpha.1. Creating that tag on GitHub triggers the matrix. A local git tag alone does not trigger Actions. All six jobs must succeed and all twelve filenames must pass validation before the draft prerelease can be created. Only the draft job gets contents write. Review downloaded checksums, sign status and install/uninstall results manually.

### Optional signing

Use repository Actions secrets only on reviewed, protected tags. Leave them unset for unsigned builds. Never commit keys or enable verbose secret logging.

* Windows uses WIN_PFX (base64 Authenticode certificate and private key) and WIN_PASSWORD. A hardware-only certificate requires a separate signing provider. Check Get-AuthenticodeSignature on the installer and the executable extracted from ZIP.
* macOS uses MAC_P12 (base64 Developer ID Application identity with private key) and MAC_PASSWORD. For notarization also configure APPLE_ID, APPLE_TEAM_ID and APPLE_APP_SPECIFIC_PASSWORD. Validate the app with codesign --verify --deep --strict, spctl --assess --type execute and xcrun stapler validate. Check the DMG separately. Signing without Apple credentials does not request notarization. On Apple Silicon, unsigned means no publisher identity. The builder requests an ad-hoc signature for local code integrity.
* Linux artifacts are unsigned. SHA-256 detects corruption but does not identify a publisher.

References [runner labels](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [electron-builder](https://www.electron.build/) · [MCP clients](MCP.md).
