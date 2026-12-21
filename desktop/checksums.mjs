import { createHash } from "node:crypto";
import {
  createReadStream,
  readdirSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  statSync,
  readFileSync,
} from "node:fs";
import pkg from "../package.json" with { type: "json" };
import assert from "node:assert/strict";
const { version } = pkg;
if (process.env.GITHUB_REF_TYPE === "tag")
  assert.equal(process.env.GITHUB_REF_NAME, "v" + version);
assert(
  readFileSync("RELEASE.md", "utf8").startsWith("# " + version + "\n") ||
    readFileSync("RELEASE.md", "utf8").startsWith("# " + version + "\r\n"),
);
if (process.argv.includes("--check-version")) process.exit(0);
const all = process.argv.includes("--all"),
  collect = process.argv.includes("--collect");
const dir = all ? "bundles" : "release";
const files = readdirSync(dir);
const platforms = {
  Windows: ["exe", "zip"],
  macOS: ["dmg", "zip"],
  Linux: ["AppImage", "deb"],
};
const selected = [];
for (const [os, exts] of Object.entries(platforms)) {
  if (
    !all &&
    os !==
      { linux: "Linux", win32: "Windows", darwin: "macOS" }[process.platform]
  )
    continue;
  for (const arch of all ? ["arm64", "x64"] : [process.arch]) {
    const prefix = "PoseFuse-" + version + "-" + os + "-" + arch + "-";
    const matches = files.filter(
      (f) =>
        f.startsWith(prefix) &&
        /^(unsigned|signed|notarized)\.(exe|zip|dmg|AppImage|deb)$/.test(
          f.slice(prefix.length),
        ),
    );
    assert.equal(matches.length, 2, prefix + " expects two packages in " + dir);
    for (const ext of exts)
      assert(
        matches.some((f) => f.endsWith("." + ext)),
        ext,
      );
    assert.equal(
      matches[0].slice(0, matches[0].lastIndexOf(".")),
      matches[1].slice(0, matches[1].lastIndexOf(".")),
    );
    selected.push(...matches);
  }
}
if (all) assert.equal(files.length, 12);
let lines = "";
for (const file of selected.sort()) {
  const src = dir + "/" + file;
  assert(statSync(src).size > 1000000);
  if (collect) {
    mkdirSync("bundles", { recursive: true });
    copyFileSync(src, "bundles/" + file);
  } else {
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(src)) hash.update(chunk);
    lines += hash.digest("hex") + "  " + file + "\n";
  }
}
if (!collect) writeFileSync(dir + "/SHA256SUMS.txt", lines);
