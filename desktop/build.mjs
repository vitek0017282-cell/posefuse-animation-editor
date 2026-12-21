import { build } from "esbuild";
import { Resvg } from "@resvg/resvg-js";
import {
  readdirSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  cpSync,
} from "node:fs";
import pkg from "../package.json" with { type: "json" };
import { createHash } from "node:crypto";
const allowed = {
  "Hero.glb":
    "b94b87af722757a3e8971d97e0968c4fca3a1963ec49f216c1935618a9723a09",
  "Blaster.glb":
    "86f8c2ff87d7f54433c2408155f108f7e196653dfd46073da8dde57f5d738d1c",
  "stride.png":
    "73a999e7d8448ca8d177edeDef321b71f0b1844c89454f4e8438591580ff0c98".toLowerCase(),
  "posefuse.svg":
    "8b5f93a92cb46e2e1288b0891efe54507135d2266100b15e39038ec019d9ead7",
};
for (const name of readdirSync("public")) {
  if (
    createHash("sha256").update(name === "posefuse.svg" ? readFileSync("dist/" + name, "utf8").split(String.fromCharCode(13,10)).join(String.fromCharCode(10)) : readFileSync("dist/" + name)).digest("hex") !== allowed[name]
  )
    throw Error("Check asset license before packaging " + name);
}
const out = "application";
mkdirSync(out + "/bridge", { recursive: true });
const { name, productName, description, author, version, license, homepage } =
  pkg;
writeFileSync(
  out + "/package.json",
  JSON.stringify({
    name,
    productName,
    version,
    description,
    author,
    license,
    homepage,
    main: "main.cjs",
  }),
);
const options = {
  bundle: true,
  platform: "node",
  target: "node22",
  external: ["./server.cjs", "electron", "bufferutil", "utf-8-validate"],
  legalComments: "eof",
};
for (const [input, dest] of Object.entries({
  "desktop/main.cjs": "main.cjs",
  "desktop/server.mjs": "server.cjs",
  "verify.ts": "bridge/verify.cjs",
  "mcp.mjs": "bridge/mcp.mjs",
})) {
  const esm = dest.endsWith(".mjs");
  await build({
    ...options,
    entryPoints: [input],
    outfile: out + "/" + dest,
    format: esm ? "esm" : "cjs",
    define: { POSEFUSE_INSTALLED: "true" },
    banner: esm
      ? {
          js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);",
        }
      : {},
  });
}
for (const f of [
  "README.md",
  "LICENSE",
  "THIRD_PARTY_NOTICES.md",
  "RELEASE.md",
])
  copyFileSync(f, out + "/" + f);
for (const f of ["dist", "plugins"])
  cpSync(f, out + "/" + f, { recursive: true });
copyFileSync("desktop/preload.cjs", out + "/preload.cjs");
const icon = new Resvg(readFileSync("public/posefuse.svg"), {
  fitTo: { mode: "width", value: 1024 },
})
  .render()
  .asPng();
writeFileSync(out + "/icon.png", icon);

let licenses = "";
for (const [dir, p] of Object.entries(
  JSON.parse(readFileSync("package-lock.json", "utf8")).packages,
)) {
  if (!dir || !existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((n) =>
    /^(license|licence|notice|ofl)(\.(md|txt))?$/i.test(n),
  )) {
    licenses += [
      dir,
      p.version,
      p.license,
      "\n",
      readFileSync(dir + "/" + file, "utf8"),
      "\n\n",
    ].join(" ");
  }
}
writeFileSync(out + "/DEPENDENCIES.txt", licenses);
