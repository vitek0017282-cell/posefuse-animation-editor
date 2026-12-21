import { z } from "zod";
const frame = z.number().int().min(0).max(36000);
const revision = z
  .string()
  .uuid()
  .describe("Latest revision from get_scene, refresh after edits");
const id = z.number().int().nonnegative();
const vec = (limit) =>
  z.array(z.number().finite().min(-limit).max(limit)).length(3);
const edit = z
  .object({
    id,
    rotate: vec(720)
      .optional()
      .describe(
        "Local XYZ Euler rotation delta in degrees relative to the base pose",
      ),
    offset: vec(100)
      .optional()
      .describe("Local translation delta, in scene units"),
    target: vec(100)
      .optional()
      .describe("World XYZ two-bone IK goal for hand or foot"),
    grip: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe("Hand finger curl from open to closed, calibrated on Hero"),
  })
  .strict();
const pose = z
  .object({
    frame,
    edits: z.array(edit).max(150),
    sourceFrame: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe("Normalized sample within source animation"),
  })
  .strict();
export const liveTools = {
  get_scene: {
    description:
      "Connect to the open PoseFuse editor. Returns live rig IDs, names, world positions, parents, embedded motion sources, timeline and revision. Read this before authoring.",
    schema: {},
  },
  sample_pose: {
    description:
      "Read local position, quaternion xyzw, scale and world position at a frame without moving the playhead.",
    schema: { revision, frame, ids: z.array(id).max(100).optional() },
  },
  create_motion: {
    write: true,
    description:
      "Author one undoable batch at 60 fps. Each key starts independently from the original timeline or current pose, or an embedded source sampled across start..end. Supply explicit keys for anticipation, contact and recovery. For source motion set sampleEvery to 2-4 and interpolation linear. Explicit edits smoothly blend over generated samples between authored frames, omitted edits fade to the base. blendIn and blendOut in frames mix motion with the original pose. Default merges, refuses occupied times unless overwrite=true. replace resets the entire timeline. Does not save files.",
    schema: {
      revision,
      name: z.string().regex(/^[\p{L}\p{N}_-]{1,48}$/u),
      start: frame,
      end: frame,
      source: id.optional(),
      blendIn: frame.optional(),
      blendOut: frame.optional(),
      sampleEvery: z.number().int().min(1).max(120).optional(),
      keys: z.array(pose).max(256),
      overwrite: z.boolean().optional(),
      replace: z.boolean().optional(),
      interpolation: z
        .enum(["smoothstep", "linear", "ease-in", "ease-out"])
        .optional(),
    },
  },
  preview_motion: {
    write: true,
    description:
      "Show a timeline frame in the editor, optionally start playback. Does not save.",
    schema: { revision, frame, play: z.boolean().optional() },
  },
  capture_view: {
    description:
      "Return a rendered image of only the live 3D viewport. Pass frames and revision while paused to compare up to six sampled poses in one labelled image.",
    schema: {
      revision: revision.optional(),
      frames: z.array(frame).min(1).max(6).optional(),
    },
  },
  export_motion: {
    write: true,
    description:
      "Export the live timeline to a new local game/exports GLB or game/animations skeletal JSON. For JSON provide a bone ID. Verify via verify_export.",
    schema: { revision, format: z.enum(["glb", "clip"]), bone: id.optional() },
  },
};
const text = z.string().trim().min(1).max(64),
  unit = z.number().min(0).max(1),
  mask = z
    .array(id)
    .min(1)
    .max(512)
    .refine((v) => new Set(v).size === v.length),
  layer = z.number().int().positive(),
  hex = z.string().regex(/^#[0-9a-f]{6}$/i);
function api(description, schema = {}, write = false) {
  return { description, schema: { revision, ...schema }, write };
}
const output = { format: z.enum(["glb", "clip"]), bone: id.optional() };
Object.assign(liveTools, {
  get_status: {
    description: "Report editor availability and next step",
    schema: {},
  },
  inspect_model: api("Inspect mesh and rig nodes"),
  get_skeleton: api("Read joint hierarchy and positions"),
  list_motion_clips: api("List embedded motion sources"),
  get_project_info: api("Inspect active clip and layer masks"),
  get_pose: api("Sample local and world transforms", {
    frame,
    ids: z.array(id).max(100).optional(),
  }),
  set_bone_transform: api(
    "Set a draft bone pose relative to current transform",
    { edit },
    true,
  ),
  create_keyframe: api(
    "Record current pose at an empty frame",
    { frame },
    true,
  ),
  update_keyframe: api(
    "Replace existing key with current pose after confirmation",
    { frame, confirm: z.literal(true) },
    true,
  ),
  delete_keyframe: api(
    "Delete one active track key after confirmation",
    { frame, confirm: z.literal(true) },
    true,
  ),
  create_animation_layer: api(
    "Create and activate masked bone layer",
    { name: text, mask },
    true,
  ),
  update_animation_layer: api(
    "Edit and activate layer",
    {
      layer,
      changes: z
        .object({
          name: text.optional(),
          enabled: z.boolean().optional(),
          weight: unit.optional(),
        })
        .strict(),
    },
    true,
  ),
  set_layer_bone_mask: api("Change layer bone IDs", { layer, mask }, true),
  validate_animation: api("Check baked keys and rig"),
  save_animation: api("Save new versioned game clip", { bone: id }, true),
  export_animation: api("Export new GLB or bone clip", output, true),
  list_assets: api("List PBR materials and embedded texture IDs"),
  import_texture: api(
    "Import PNG/JPEG data URL under 900 KB encoded",
    {
      data: z
        .string()
        .max(900000)
        .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/),
    },
    true,
  ),
  inspect_material: api("Read PBR values", { id }),
  assign_texture: api(
    "Assign embedded texture ID to PBR slot",
    {
      id,
      texture: z.string().uuid(),
      slot: z.enum(["base", "normal", "glow", "mr"]),
    },
    true,
  ),
  update_material: api(
    "Edit PBR and UV properties",
    {
      id,
      changes: z
        .object({
          color: hex.optional(),
          emissive: hex.optional(),
          roughness: unit.optional(),
          metallic: unit.optional(),
          scale: z.number().positive().max(100).optional(),
          angle: z.number().min(-360).max(360).optional(),
        })
        .strict(),
    },
    true,
  ),
  validate_assets: api("Check material references and decode textures"),
  export_project_assets: api("Write animated GLB with materials", {}, true),
});
