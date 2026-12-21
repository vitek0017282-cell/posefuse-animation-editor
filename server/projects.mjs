import { spawn } from "node:child_process";
import {
  mkdir,
  lstat,
  readFile,
  readdir,
  rename,
  copyFile,
  writeFile,
  unlink,
  link,
} from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import { constants } from "node:fs";
const resources = process.env.POSEFUSE_RESOURCES || ".";
const root = path.resolve(
  process.env.POSEFUSE_PROJECTS || process.env.KEYFRAME_PROJECTS || "projects",
);
const file = (name) => name + ".keyframe.json";
function safe(s) {
  if (
    typeof s !== "string" ||
    !/^[(\p{L}\p{M}\p{N}_ )-]{1,72}$/u.test(s) ||
    !s.trim() ||
    s !== s.trim() ||
    /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)
  )
    throw Error(
      "Имя или папка недопустимы. Используйте буквы, пробелы, цифры, скобки, _ или -.",
    );
  return s;
}
const hash = (data) => createHash("sha256").update(data).digest("hex");
async function regular(p, folder = false) {
  const info = await lstat(p).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  if (
    info &&
    (info.isSymbolicLink() || !(folder ? info.isDirectory() : info.isFile()))
  )
    throw Error("Ссылки и специальные файлы запрещены");
  return info;
}
async function project(q) {
  if (q.action === "plugins") {
    const result = [];
    for (const f of await readdir(path.join(resources, "plugins")))
      if (f.endsWith(".json")) {
        try {
          const p = path.join(resources, "plugins", f);
          const info = await regular(p);
          if (info.size > 32768) throw Error();
          const raw = await readFile(p, "utf8");
          result.push({
            file: f,
            hash: hash(raw),
            manifest: JSON.parse(raw.replace(/^\uFEFF/, "")),
          });
        } catch {
          result.push({ file: f, error: "Ошибка чтения манифеста" });
        }
      }
    return result;
  }
  if (q.action === "docs")
    return readFile(path.join(resources, "README.md"), "utf8");
  if (q.action === "root") return root;
  if (q.action === "folders") {
    await mkdir(root, { recursive: true });
    return (await readdir(root, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && !d.isSymbolicLink())
      .map((d) => d.name)
      .filter((n) => {
        try {
          return !!safe(n);
        } catch {
          return false;
        }
      });
  }
  const name = safe(q.name),
    folder = safe(q.folder),
    dir = path.join(root, folder);
  await mkdir(root, { recursive: true });
  await regular(root, true);
  if (!(await regular(dir, true))) await mkdir(dir);
  const dest = path.join(dir, file(name));
  const exists = await regular(dest);
  if (q.action === "new" && exists)
    throw Error("Проект с таким именем уже существует");
  if (q.action !== "new" && !exists)
    throw Error("Проект не найден. Откройте файл с диска.");
  const data = exists ? await readFile(dest) : null;
  const rev = data ? hash(data) : null;
  if (q.action === "read") return { doc: JSON.parse(data), rev };
  if (q.action !== "new" && q.rev !== rev)
    throw Error("Файл изменён на диске. Сохраните копию под другим именем.");
  if (q.action === "reveal") {
    const opener =
      process.platform === "win32"
        ? "explorer.exe"
        : process.platform === "darwin"
          ? "open"
          : "xdg-open";
    await new Promise((resolve, reject) =>
      spawn(opener, [dir], { stdio: "ignore" })
        .once("spawn", resolve)
        .once("error", reject),
    );
    return true;
  }
  if (q.action === "trash") {
    await rename(dest, dest + ".deleted-" + randomUUID() + ".bak");
    return true;
  }
  if (q.action === "rename") {
    const target = path.join(dir, file(safe(q.to)));
    if (await regular(target)) throw Error("Имя уже занято");
    await link(dest, target);
    await unlink(dest);
    return { rev };
  }
  if (
    !["new", "save"].includes(q.action) ||
    q.doc?.version !== 1 ||
    !q.doc.models?.length ||
    !q.doc.state?.p?.length
  )
    throw Error("Неверный проект");
  const raw = JSON.stringify(q.doc);
  const tmp = dest + "." + randomUUID() + ".tmp";
  await writeFile(tmp, raw, { flag: "wx" });
  if (data) {
    const bak = dest + "." + Date.now() + ".bak";
    await copyFile(dest, bak, constants.COPYFILE_EXCL);
    await rename(tmp, dest);
  } else {
    await link(tmp, dest);
    await unlink(tmp);
  }
  return { rev: hash(raw) };
}
export function workspace(server) {
  let queue = Promise.resolve();
  server.middlewares.use("/__keyframe", async (req, res) => {
    if (
      req.method !== "POST" ||
      !/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host) ||
      req.headers.origin !== "http://" + req.headers.host ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.statusCode = 403;
      return res.end();
    }
    res.setHeader("Content-Type", "application/json");
    try {
      const parts = [];
      let bytes = 0;
      for await (const b of req) {
        if ((bytes += b.length) > 180 * 1024 * 1024)
          throw Error("Проект превышает 180 МБ");
        parts.push(b);
      }
      const q = JSON.parse(Buffer.concat(parts));
      const job = queue.then(() => project(q));
      queue = job.catch(() => {});
      res.end(JSON.stringify(await job));
    } catch (e) {
      res.statusCode = 400;
      res.end(
        JSON.stringify({
          error: e.code
            ? "Ошибка диска. Проверьте папку, свободное место и права записи."
            : e.message,
        }),
      );
    }
  });
}
