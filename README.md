# PoseFuse

**Desktop Alpha · Windows, macOS and Linux targets**

Pose characters in Babylon.js, key an entire scene and export a motion for playback. The optional local MCP server lets a coding agent inspect the rig and author editable poses. PoseFuse has no gameplay framework.

![Two bone layers and a textured Hero in the editor](docs/editor.jpg)

## Run from source

[Installation, recovery and release guide](docs/Desktop.md) · [Connect a local agent](docs/MCP.md)

Use Node.js 22.16+ with npm from the checkout root. Use npm.cmd in PowerShell if script execution is restricted.

```sh
npm ci
npm run editor
```

F5 in VS Code launches the same Electron host. For browser development use npm run dev on port 5173. Desktop uses 127.0.0.1:5186. Close other copies first. Static dist lacks the project APIs. Paths below are relative to the checkout in development or the installed Workspace described in the guide.

```sh
npm run build
npx playwright install chromium
npm test
npm run test:alpha
npm run test:delivery
npm run pack
npm run checksums
npm run test:desktop
```

Run browser tests in a disposable checkout. They write sample exports, screenshots and video. Desktop smoke detects the unpacked build. Pass an executable path after -- to test an installed copy. Packaging uses the host OS and Node architecture. Output goes into release/.

## First animation

1. Choose Hero or import a weighted GLB. For glTF select the JSON, buffers and images together. Use distinct filenames, a single rig, unique joint names and embedded resources for GLB. A static mesh can be a prop only. Drag a hand or foot with D, orbit with Alt and drag, select a joint in the tree, or use the hand controls. G/R/S operate on transforms. FPS splits the view.
2. Press Space, adjust a pose and press Space again. The step advances the cursor. Enter plays. Arrows step, Shift with arrows jumps between keys. Shift-click diamonds to select several. Backspace follows selection context. Ctrl+Z and Ctrl+Y undo and redo. Import resets undo history.
3. In Properties expand **Layers & materials**. After keying Base, select bones and add a named bone layer. Choose its timeline, key poses, change its weight and toggle visibility. Use the selected bones button to replace its mask. Local transforms blend in stack order, with quaternion slerp. Work at full weight while keying, then adjust the mix. The inspector may show uncommitted edits until you scrub. Space records full poses but only masked bones affect playback. Clearing Base clears the layer stack. Keep a copy before changing masks.
4. Choose a PBR material, a map slot and a local PNG or JPEG. The viewport previews changes. The packed map expects roughness in green and metalness in blue. Scale and angle in degrees affect imported maps together. Set a nonblack emissive color for glow. Only base-color PNG was exercised end to end. UV transforms, normal orientation and PBR appearance need review in your target renderer.
5. Compare easing and strength with the curve control. This changes sampling, not source keys. Ctrl+S writes a local project in projects/Personal by default. Reopen from Recent or Open. Keep backups. Project files may contain embedded models and textures.
6. Export **Game scene** to game/exports for a GLB containing materials, props and a PoseFuse animation. Select a bone for **Skeletal clip** in game/animations, paired with game/models. The latter is motion only. Layers bake at 60 fps when enabled. Open File → Clips to review a JSON export in the independent Babylon runtime. Video export depends on local WebCodecs and GPU support.

## Alpha boundaries

Only trusted local assets and clients. Desktop and browser tests use Hero. Rig conventions, complex glTF extensions, custom shaders, multi-rig scenes and cross-engine retargeting need additional testing. No Unreal or Unity gameplay integration is claimed. Layer baking uses memory proportional to duration and rig size, with a 500,000 node-frame limit. Save source projects before exporting. Interface translations are partial. The format can change before 1.0.

[Русский](docs/RU.md) · [MCP setup](docs/MCP.md) · [Formats and plugins](docs/FORMAT.md) · [Release notes](RELEASE.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE) · [Notices](THIRD_PARTY_NOTICES.md)
