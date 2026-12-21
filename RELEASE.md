# 0.1.0-alpha.1

First desktop Alpha candidate. The desktop host now uses Electron. The animation editor includes skeletal GLB/glTF import, masked pose layers, PBR overrides, timeline editing, JSON and animated GLB export, a Babylon clip viewer and a local MCP bridge.

Choose your OS and CPU in the filename. Verify your download against SHA256SUMS.txt before opening it. Windows offers NSIS EXE and ZIP, macOS offers DMG and ZIP, Linux offers AppImage and DEB. Each targets x64 or arm64 separately. Files marked unsigned have no publisher signature. SmartScreen or Gatekeeper may warn or block execution. Only macOS files marked notarized were configured for notarization.

Back up Workspace before upgrading. Existing checkout projects must be opened explicitly. The optional MCP client needs Node.js 22.16+ and the installed bridge path. See docs/Desktop.md and docs/MCP.md in the tagged source.

Alpha limits include partial localization, a single local desktop instance on port 5186, trusted assets and clients only, high memory use for long layer bakes, incomplete rig coverage and driver-dependent video encoding. No automatic updates or game-engine retargeting. Validate playback in your target game. Build success alone does not certify hardware compatibility.
