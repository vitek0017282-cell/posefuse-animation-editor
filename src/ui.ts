import {
  createElement,
  Play,
  MousePointer2,
  FolderOpen,
  Settings,
  BookOpen,
  Plus,
  History,
  Box,
  FileUp,
  Save,
  Upload,
  Undo2,
  Redo2,
  SkipBack,
  SkipForward,
  Repeat2,
  Move3d,
  Rotate3d,
  Scale3d,
  PanelLeft,
  PanelRight,
  Ellipsis,
  DiamondPlus,
  FileBox,
  Minus,
  Library,
  Clapperboard,
  Video,
  Download,
} from "lucide";
export const el = (id: string) => document.getElementById(id)!;
export const nativeInput = (id: string) => el(id) as HTMLInputElement;
export function icon(b: HTMLElement, shape: typeof Box) {
  if (b.textContent?.trim()) b.classList.add("with-icon");
  const svg = createElement(shape);
  svg.setAttribute("width", "17");
  svg.setAttribute("height", "17");
  b.prepend(svg);
}
export function icons() {
  for (const [id, shape, title, label] of [
    ["guide", BookOpen],
    ["preferences", Settings],
    ["newProject", Plus],
    ["openStart", FolderOpen],
    ["demo", Box],
    ["recover", History],
    ["startImport", FileUp],
    ["save", Save],
    ["import", Upload, "Импорт модели", "Импорт"],
    ["open", FolderOpen],
    ["prefs", Settings],
    ["more", Ellipsis],
    ["left", PanelLeft, "Иерархия", ""],
    ["right", PanelRight, "Свойства", ""],
    ["d", MousePointer2, "Тянуть мышью · D", "Тянуть"],
    ["g", Move3d, "Перемещение", "G"],
    ["r", Rotate3d, "Вращение", "R"],
    ["s", Scale3d, "Масштаб", "S"],
    ["play", Play, "Воспроизведение · Enter", ""],
    ["undo", Undo2, "Отменить · Ctrl+Z", ""],
    ["redo", Redo2, "Повторить · Ctrl+Y", ""],
    ["prev", SkipBack, "Кадр назад", ""],
    ["next", SkipForward, "Кадр вперёд", ""],
    ["loop", Repeat2, "Зациклить", ""],
    ["key", DiamondPlus, "Сохранить позу", "Поза · Пробел"],
    ["plus", Plus, "Приблизить", ""],
    ["minus", Minus, "Отдалить", ""],
    ["catalog", Library],
    ["publish", Clapperboard, "Только кости одного персонажа"],
    ["fps", Video, "От первого лица", "FPS"],
    ["export", Download, "Вся сцена с движением предметов"],
  ] as const) {
    const b = el(id);
    if (title) b.title = title;
    if (label !== undefined) b.textContent = label;
    icon(b, shape);
  }
  el("play").title = "Воспроизведение · Enter";
}
export { FileBox };
export function button(text: string, fn: () => void, parent?: HTMLElement) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = fn;
  parent?.append(b);
  return b;
}
export function dialog(title: string) {
  const d = document.createElement("dialog");
  document.body.append(d);
  const h = document.createElement("h2");
  h.textContent = title;
  d.append(h);
  d.onclose = () => d.remove();
  d.showModal();
  return d;
}
export async function rpc<T>(action: string, params: object = {}): Promise<T> {
  const res = await fetch("/__keyframe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...params, action }),
  });
  if (!res.headers.get("content-type")?.includes("json"))
    throw Error("Запустите PoseFuse через editor.mjs");
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
export function notify(e: unknown) {
  const text = e instanceof Error ? e.message : String(e);
  el(el("welcome").hidden ? "status" : "notice").textContent = text;
}
export function label(title: string, input: HTMLElement, parent: HTMLElement) {
  const l = document.createElement("label");
  l.append(title, input);
  parent.append(l);
  return l;
}
export function row(d: HTMLElement) {
  const bar = document.createElement("div");
  bar.className = "bar";
  d.append(bar);
  return bar;
}
export function ask(
  title: string,
  fields: Record<string, string>,
  note = "",
  confirmText = "Продолжить",
) {
  return new Promise<Record<string, string> | null>((resolve) => {
    const d = dialog(title);
    if (note) {
      const p = document.createElement("p");
      p.textContent = note;
      d.append(p);
    }
    const entries = Object.entries(fields).map(([name, v]) => {
      const i = document.createElement("input");
      i.value = v;
      label(name, i, d);
      return [name, i] as const;
    });
    const bar = row(d);
    button("Отмена", () => d.close(), bar);
    const ok = button(
      confirmText,
      () => {
        resolve(
          Object.fromEntries(entries.map(([k, v]) => [k, v.value.trim()])),
        );
        d.close();
      },
      bar,
    );
    ok.className = "primary";
    d.addEventListener("close", () => resolve(null));
    entries[0]?.[1].select();
    d.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        ok.click();
      }
    };
  });
}
