# Data contract

Project v1 is UTF-8 JSON with models in import order (name and bundled URL or data URI) and state. Only PoseFuse should edit node indices. A project uses the actual embedded model or bundled model name. It has no independent per-asset digest. Keep bundled models at the hashes in the notices. Older v1 projects can omit layers and surface. Older editors may silently ignore these additions.

state.keys stores base keys, layers stores ordered objects with name, enabled, weight (0–1), mask (node indices) and keys. active is zero for Base or a one-based layer ID. Each key has integer t and a p array of local transforms in node order. Each transform is position xyz, unit quaternion xyzw and scale xyz. The nearest end pose holds outside the track. Enabled tracks override the running pose on their mask only. surface.assets maps texture UUIDs to image data URLs. surface.values maps the first mesh index for a shared PBR material to overrides. Slots are base, normal, glow and mr. Material edits travel in the project and GLB, not the bone clip.

## Runtime

For an executable example see src/game/preview.ts. Each *.echoanim.json has version 1, name, modelId (SHA-256 of exact stored model bytes), extension, bones, parents (-1 for roots), fps 60, durationFrames, interpolation, optional strength and keys in bone order. Timing is in frames. Position and scale use linear blending, rotations use shortest-path spherical interpolation with eased time. Smoothstep, linear, ease-in and ease-out are available. Active layers are sampled on integer frames. Between baked samples a runtime may differ slightly. Pass the actual loaded digest and joints to bindClip from src/game/player.ts. Stop embedded groups before calling the returned function with elapsed seconds and a loop flag. See verify.ts for rejection and per-frame checks.

## Plugin API 1

plugins/stride.json is the declarative example. Manifest fields are name, description, author, version, api 1, keyframeMajor 1, capabilities and commands. Only timeline.hold is supported. Each command specifies title, type and frames. With two free times the command inserts the current pose twice on the active track. Enable or revoke the manifest in Settings. Consent is local and bound to its content hash. Review errors in the plugin panel. No third-party scripts or shell commands are loaded.
