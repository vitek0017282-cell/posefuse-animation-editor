# Local MCP setup

For an installed package, start PoseFuse once. Install Node.js 22.16+ for the stdio client. The desktop GUI runs independently. Replace C:/PoseFuse/resources/bridge/mcp.mjs in the four examples with the absolute path below. Use the absolute Node binary if the client has no Node on PATH. Keep verify.cjs alongside mcp.mjs. No npm install is needed in the installation directory.

* Windows uses resources/bridge/mcp.mjs next to PoseFuse.exe.
* macOS uses /Applications/PoseFuse.app/Contents/Resources/bridge/mcp.mjs.
* Linux DEB uses resources/bridge/mcp.mjs under the installed app directory. Locate it with `dpkg -L posefuse-studio | grep '/bridge/mcp.mjs$'`. For AppImage run the file with --appimage-extract in a clean folder. Use the absolute path under squashfs-root/resources/bridge and refresh that copy on upgrades.
* Source development uses npm ci and the absolute checkout mcp.mjs instead. Pair it only with npm run editor from the same checkout.

Merge only the fragment for your client. Restart it after edits. The client owns the stdio process and closes it on disconnect. Closing PoseFuse stops the live socket. Offline export tools can still access the library. A fresh installation uses its own Workspace. Open an existing project explicitly before calling editing tools.

## Codex

[Official guide](https://developers.openai.com/codex/mcp/). Use .codex/config.toml in a trusted project. Check codex mcp get posefuse and /mcp in a fresh session.

```toml
[mcp_servers.posefuse]
command = "node"
args = ["C:/PoseFuse/resources/bridge/mcp.mjs"]
startup_timeout_sec = 30
tool_timeout_sec = 150
```

## Claude Code

[Official guide](https://code.claude.com/docs/en/mcp). Use workspace .mcp.json, review project approval and check claude mcp get posefuse and /mcp.

```json
{"mcpServers":{"posefuse":{"type":"stdio","command":"node","args":["C:/PoseFuse/resources/bridge/mcp.mjs"]}}}
```

## Google Antigravity

[Official guide](https://antigravity.google/docs/mcp/?tab=ide). CLI workspace configuration goes in .agents/mcp_config.json. Use the MCP Servers panel’s Copy Config File Path for the global config (~/.gemini/config/mcp_config.json). Edit only the configuration appropriate to your client and reload.

```json
{"mcpServers":{"posefuse":{"command":"node","args":["C:/PoseFuse/resources/bridge/mcp.mjs"]}}}
```

## OpenCode

[Official guide](https://opencode.ai/docs/mcp-servers/). In opencode.json add a local command array and check opencode mcp list.

```json
{"mcp":{"posefuse":{"type":"local","command":["node","C:/PoseFuse/resources/bridge/mcp.mjs"],"enabled":true,"timeout":150000}}}
```

## Connection and troubleshooting

Start PoseFuse, open a project and enable Settings → Integrations → Live MCP. Close Settings. Ask the agent for get_status and get_scene. Green means listening. The badge reports the last caller. Disable it to revoke live access. Read-only blocks scene edits. Five offline tools remain independent. Set POSEFUSE_READONLY=1 in server environment to block all MCP writes including installation.

Only trust local processes and agents. The bridge checks loopback, browser origin and checkout identity in development and a per-launch key in the installed workspace. It does not authenticate individual OS users. Agent clients may transmit tool results to their model. PoseFuse has no hosted AI service.

- Missing tools — restart the client session and check node tools/posefuse.mjs list.
- Offline — check node tools/posefuse.mjs get_status, npm ci, executable paths and port 5186. For npm run dev set POSEFUSE_PORT to 5173 in server environment.
- Unavailable — close another copy, choose Hero and check the switch. Refresh get_scene after a stale revision. Send one request at a time.
- File unavailable — use the same checkout, check permissions and matching model digest. Offline catalog excludes QA_ names.

| Client | Evidence |
|---|---|
| Codex | get_scene, create_motion, capture_view, preview_motion and export on the original checkout. Alpha tested via SDK |
| Claude Code | Original project registration detected, approval pending. Alpha not connected |
| Antigravity | Documentation only |
| OpenCode | Documentation only |

## Live tools

Use advertised schemas. Read revision from get_scene before each change. Node and source IDs are specific to the session.

- get_status reports readiness. get_scene returns rig IDs, world positions, sources and revision. inspect_model lists nodes. get_skeleton lists joints. list_motion_clips lists embedded groups. get_project_info includes layer IDs and masks.
- get_pose and sample_pose sample one frame. set_bone_transform changes the draft. create_keyframe records the current pose. update_keyframe and delete_keyframe require confirm true and editor confirmation. create_motion applies one undoable batch. Use source with sampleEvery 2–4, linear interpolation and optional blendIn and blendOut. Keys contain frame and edits. Edits use id, rotate in local degrees, offset in local units, target for world-space hand or foot IK and grip from 0 to 1.
- create_animation_layer creates a bone mask. update_animation_layer edits and activates a layer. set_layer_bone_mask changes membership. Key operations target the active track. preview_motion seeks or plays. capture_view returns JPEG or compares up to six frames. validate_animation checks baked shape and numbers.
- list_assets reports texture IDs and materials. import_texture accepts PNG/JPEG data URLs up to 900000 characters. inspect_material reads PBR values. assign_texture sets a slot. update_material changes colors, factors and UV. validate_assets checks overrides and decodes images.
- save_animation writes new JSON using a bone ID. export_animation and export_motion write GLB or clip. export_project_assets writes animated GLB with materials. Ctrl+S separately saves the editable project.
- list_exports, inspect_export, read_key and verify_export operate across exports of this checkout. GLB validation is structural. JSON verification checks the skeleton and every frame. install_export takes the inspected SHA-256 and creates a unique folder under game/imports or operator-configured POSEFUSE_GAME_DIR. It does not edit gameplay code.
