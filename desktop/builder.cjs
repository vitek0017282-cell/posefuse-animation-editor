const { arch, platform, env } = process;
const signed = !!env.CSC_LINK && platform !== "linux";
const notarize = signed && platform === "darwin" && !!env.APPLE_ID;
if (!signed) env.CSC_IDENTITY_AUTO_DISCOVERY = "false";
if (notarize && !(env.APPLE_TEAM_ID && env.APPLE_APP_SPECIFIC_PASSWORD))
  throw Error("Incomplete Apple credentials");
const os = { win32: "Windows", darwin: "macOS", linux: "Linux" }[platform];
if (!os || !["x64", "arm64"].includes(arch))
  throw Error("Unsupported build host");
module.exports = {
  appId: "io.github.posefuse.studio",
  productName: "PoseFuse",
  directories: { app: "application", output: "release" },
  electronVersion: require("../package.json").devDependencies.electron,
  electronDist: require("node:path").resolve("node_modules/electron/dist"),
  artifactName:
    "PoseFuse-${version}-" +
    os +
    "-" +
    arch +
    "-" +
    (signed ? (notarize ? "notarized" : "signed") : "unsigned") +
    ".${ext}",
  compression: "normal",
  files: [
    "*.cjs",
    "icon.png",
    "dist/**/*",
    "plugins/stride.json",
    "*.md",
    "LICENSE",
    "*.txt",
    "!node_modules/**",
  ],
  extraResources: [
    {
      from: "application/bridge",
      to: "bridge",
      filter: ["mcp.mjs", "verify.cjs"],
    },
  ],
  forceCodeSigning: signed,
  npmRebuild: false,
  publish: null,
  win: { target: ["nsis", "zip"], icon: "desktop/posefuse.ico" },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    runAfterFinish: false,
  },
  mac: {
    target: ["dmg", "zip"],
    category: "public.app-category.graphics-design",
    icon: "application/icon.png",
    hardenedRuntime: signed,
    notarize,
    identity: signed ? undefined : arch === "arm64" ? "-" : null,
  },
  linux: {
    target: ["AppImage", "deb"],
    icon: "application/icon.png",
    category: "Graphics",
    maintainer:
      "PoseFuse contributors <vitek0017282-cell@users.noreply.github.com>",
    executableName: "posefuse",
  },
};
