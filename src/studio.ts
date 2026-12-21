import { MeshBuilder, Color4, Vector3 as V } from "@babylonjs/core";
import { el, button, row, dialog, icon, rpc, label } from "./ui";
import { scene } from "./stage";
import {
  Folder,
  ChevronDown,
  Ellipsis,
  PersonStanding,
  Clapperboard,
} from "lucide";
export const tr = (en: string, ru: string) =>
  document.documentElement.lang === "en" ? en : ru;
export const full = (root: string, folder: string, name?: string) =>
  [root, folder, ...(name ? [name + ".keyframe.json"] : [])].join(
    root.includes("\\") ? "\\" : "/",
  );
export function studio() {
  const lines: V[][] = [],
    colors: Color4[][] = [];
  for (let i = -40; i <= 40; i++)
    for (const x of [false, true]) {
      const a = i / 4;
      lines.push(
        [-10, 0, 10].map((b) => (x ? new V(a, 0, b) : new V(b, 0, a))),
      );
      const c =
        i === 0
          ? Color4.FromHexString(x ? "#3B82F65A" : "#EF44445A")
          : new Color4(
              i % 4 ? 0.13 : 0.18,
              i % 4 ? 0.145 : 0.19,
              i % 4 ? 0.16 : 0.21,
              0.9,
            );
      colors.push([
        new Color4(0.093, 0.104, 0.119, 0),
        c,
        new Color4(0.093, 0.104, 0.119, 0),
      ]);
    }
  MeshBuilder.CreateLineSystem("Floor", { lines, colors }, scene).isPickable =
    false;
  const header = document.querySelector("header")!;
  const block = () => {
    const div = document.createElement("div");
    header.append(div);
    return div;
  };
  const left = block(),
    center = block(),
    right = block();
  left.append(el("home"), el("projectName"), el("state"), el("more"));
  el("more").replaceChildren(document.createTextNode("Файл"));
  el("more").append(iconNode(ChevronDown));
  right.append(el("clipname"), el("left"), el("right"), el("prefs"));
  for (const child of Array.from(header.children))
    if (![left, center, right].includes(child as HTMLDivElement))
      (child as HTMLElement).hidden = true;
  center.className = "segments";
  for (const [id, text, shape] of [
    ["pose", "Позинг", PersonStanding],
    ["animate", "Анимация", Clapperboard],
  ] as const) {
    const b = button(
      text,
      () => {
        document.body.classList.toggle("posing", id === "pose");
        for (const c of center.children)
          c.setAttribute("aria-pressed", String(c === b));
      },
      center,
    );
    b.id = id;
    icon(b, shape);
  }
  el("animate").click();
  document.addEventListener(
    "keydown",
    (e) => {
      if (!e.ctrlKey || document.querySelector("dialog[open]")) return;
      if (e.code === "KeyO" || e.code === "KeyN") {
        e.preventDefault();
        if (e.repeat) return;
        if (e.code === "KeyO") el("import").click();
        else if (!el("welcome").hidden) el("newProject").click();
        else el("newFromEditor").click();
      }
    },
    true,
  );
  const clips = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Анимации модели";
  el("clips").before(clips);
  clips.append(summary, el("clips"));
  clips.id = "library";
  for (const pose of document.querySelectorAll(".aimPose")) clips.before(pose);
}
export function iconNode(shape: typeof Folder) {
  const span = document.createElement("span");
  icon(span, shape);
  return span.firstElementChild!;
}
export function friendly(raw: string) {
  if (!raw.startsWith("DEF-")) return raw;
  const parts = raw.slice(4).replace(/^f_/, "").split(".");
  const names: Record<string, string> = {
    hips: "Таз",
    spine: "Позвоночник",
    neck: "Шея",
    head: "Голова",
    shoulder: "Плечо",
    upper_arm: "Плечевая кость",
    forearm: "Предплечье",
    hand: "Кисть",
    index: "Указательный",
    middle: "Средний",
    pinky: "Мизинец",
    ring: "Безымянный",
    thumb: "Большой",
    thigh: "Бедро",
    shin: "Голень",
    foot: "Стопа",
    toe: "Носок",
    L: "Л",
    R: "П",
  };
  return parts
    .map((p) =>
      tr(
        p.replaceAll("_", " ").replace(/^./, (v) => v.toUpperCase()),
        names[p] ?? p,
      ),
    )
    .join(" · ");
}
export function projectForm(
  root: string,
  name: string,
  folder: string,
  create: boolean,
) {
  return new Promise<{ name: string; folder: string } | null>((resolve) => {
    const d = dialog(create ? "Создать проект" : "Сохранить как…");
    d.className = "project-form";
    const title = document.createElement("input");
    title.value = name;
    title.maxLength = 72;
    title.autofocus = true;
    label(tr("Project name", "Название проекта"), title, d);
    const path = document.createElement("div");
    path.className = "path";
    path.append(iconNode(Folder));
    const base = document.createElement("span");
    base.textContent = full(root, "");
    base.title = root;
    path.append(base);
    const dir = document.createElement("input");
    dir.value = folder;
    dir.maxLength = 72;
    path.append(dir);
    label(tr("Save location", "Директория сохранения"), path, d);
    const preview = document.createElement("code");
    d.append(preview);
    const err = document.createElement("p");
    err.className = "error";
    err.setAttribute("role", "alert");
    d.append(err);
    const actions = row(d);
    button("Отмена", () => d.close(), actions);
    const ok = button(
      create ? "Создать проект" : "Сохранить",
      () => {
        if (valid()) {
          resolve({ name: title.value, folder: dir.value });
          d.close();
        }
      },
      actions,
    );
    ok.className = "primary";
    function valid() {
      const good = [title.value, dir.value].every(
        (v) =>
          /^[(\p{L}\p{M}\p{N}_ )-]{1,72}$/u.test(v) &&
          v === v.trim() &&
          !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(v),
      );
      preview.textContent = full(root, dir.value, title.value);
      err.textContent = good
        ? ""
        : tr(
            "Use letters, numbers, spaces, parentheses, _ or -.",
            "Используйте буквы, цифры, пробелы, скобки, _ или -.",
          );
      ok.disabled = !good;
      return good;
    }
    button(
      tr("Browse…", "Обзор…"),
      async () => {
        try {
          const choices = await rpc<string[]>("folders");
          const picker = dialog(tr("Project folders", "Папки проектов"));
          const box = document.createElement("div");
          box.className = "options";
          picker.append(box);
          for (const f of new Set([folder, ...choices]))
            button(
              full(root, f),
              () => {
                dir.value = f;
                valid();
                picker.close();
              },
              box,
            );
          button(
            tr("New folder…", "Новая папка…"),
            () => {
              picker.close();
              dir.select();
            },
            box,
          );
          button("Отмена", () => picker.close(), box);
        } catch (e) {
          err.textContent = String(e);
        }
      },
      path,
    );
    d.oninput = valid;
    d.onkeydown = (e) => {
      if (e.key === "Enter" && e.target instanceof HTMLInputElement) ok.click();
    };
    d.addEventListener("close", () => resolve(null));
    valid();
    title.select();
  });
}
export function quick(id: string, subtitle: string, shortcut = "") {
  const b = el(id);
  const text = document.createElement("div");
  for (const node of Array.from(b.childNodes))
    if (node.nodeType === 3) text.append(node);
  const small = document.createElement("small");
  small.textContent = subtitle;
  text.append(small);
  b.append(text);
  if (shortcut) {
    const k = document.createElement("kbd");
    k.textContent = shortcut;
    b.append(k);
  }
  return small;
}
export function menuIcon() {
  return iconNode(Ellipsis);
}
