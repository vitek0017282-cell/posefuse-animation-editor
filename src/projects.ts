import { studio, menuIcon, quick, tr, full, projectForm } from "./studio";
import { PersonStanding, Plus } from "lucide";
import { get, set } from "idb-keyval";
import {
  ask,
  button,
  dialog,
  el,
  FileBox,
  icon,
  icons,
  notify,
  rpc,
} from "./ui";
import { options } from "./settings";
import { tools } from "./plugins";

type Ref = {
  name: string;
  folder: string;
  rev: string;
  updated?: number;
  bones?: number;
  frames?: number;
  thumb?: string;
};
let current: Ref | undefined;
const home = el("welcome");
const recent = () =>
  JSON.parse(localStorage.getItem("recent-v1") || "[]") as Ref[];
const same = (a: Ref, b: Ref) => a.name === b.name && a.folder === b.folder;
function identify(r?: Ref) {
  current = r;
  el("projectName").textContent = r?.name ?? "Без имени";
  if (r)
    localStorage.setItem(
      "recent-v1",
      JSON.stringify([r, ...recent().filter((i) => !same(i, r))].slice(0, 12)),
    );
}
export function projects<T>(api: {
  doc: () => T;
  bones: () => number;
  open: (d: T) => Promise<void>;
  fresh: () => Promise<void>;
  clean: () => void;
  changed: () => boolean;
  stop: () => void;
}) {
  icons();
  icon(el("startNew"), Plus);
  const backup = quick("recover", "", "");
  const start = quick("startNew", "", "Ctrl N"),
    hero = quick("demo", ""),
    imp = quick("startImport", "", "Ctrl O");
  function translate() {
    start.textContent = tr(
      "Name your scene and choose a folder",
      "Имя сцены и папка проекта",
    );
    hero.textContent = tr(
      "Pose 53 bones in the sample rig",
      "Готовый скелет из 53 костей",
    );
    imp.textContent = tr("Start with your own model", "Начать со своей модели");
    const stamp = localStorage.getItem("pf-backup");
    backup.textContent = stamp
      ? new Date(+stamp).toLocaleString(document.documentElement.lang)
      : tr("Check local recovery data", "Проверить локальную копию");
    list();
  }
  document.addEventListener("pf-language", translate);
  el("startNew").onclick = () => el("newProject").click();
  let root = "projects",
    busy = false;
  async function guarded(fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (e) {
      notify(e);
    } finally {
      busy = false;
    }
  }
  async function list() {
    const target = el("recent");
    target.replaceChildren();
    const files = recent();
    if (!files.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Здесь появятся ваши сохранённые проекты";
      target.append(empty);
    }
    for (const ref of files) {
      const b = button(
        "",
        () =>
          guarded(async () => {
            const { doc, rev } = await rpc<{ doc: T; rev: string }>(
              "read",
              ref,
            );
            await api.open(doc);
            identify({ ...ref, rev });
            home.hidden = true;
          }),
        target,
      );
      const card = document.createElement("article");
      target.append(card);
      card.append(b);
      const cover = document.createElement("div");
      cover.className = "cover";
      b.append(cover);
      if (ref.thumb?.startsWith("data:image/jpeg")) {
        const image = new Image();
        image.src = ref.thumb;
        cover.append(image);
      } else icon(cover, PersonStanding);
      const menu = button(
        "",
        () => {
          const d = dialog(ref.name),
            box = document.createElement("div");
          box.className = "options";
          d.append(box);
          button(
            "Открыть",
            () => {
              d.close();
              b.click();
            },
            box,
          );
          button(
            "Переименовать",
            () => {
              d.close();
              guarded(async () => {
                identify(ref);
                try {
                  await rename();
                } finally {
                  identify();
                  list();
                }
              });
            },
            box,
          );
          button(
            tr("Show in folder", "Показать в папке"),
            () => {
              d.close();
              guarded(async () => {
                await rpc("reveal", ref);
              });
            },
            box,
          );
          button(
            tr("Delete", "Удалить"),
            () => {
              d.close();
              if (
                confirm(
                  tr(
                    "Move to a .bak backup? ",
                    "Переместить в резервную копию .bak? ",
                  ) + ref.name,
                )
              )
                guarded(async () => {
                  await rpc("trash", ref);
                  localStorage.setItem(
                    "recent-v1",
                    JSON.stringify(recent().filter((r) => !same(r, ref))),
                  );
                  list();
                });
            },
            box,
          );
          button("Назад", () => d.close(), box);
        },
        card,
      );
      menu.append(menuIcon());
      menu.className = "dots";
      menu.title = tr("Project actions", "Действия проекта");

      const t = document.createElement("b");
      t.textContent = ref.name;
      const small = document.createElement("small");
      b.title = full(root, ref.folder, ref.name);
      small.textContent = ref.updated
        ? new Date(ref.updated).toLocaleDateString(
            document.documentElement.lang,
          ) +
          " · " +
          ref.bones +
          tr(" bones", " кост.") +
          " · " +
          ref.frames +
          tr(" frames", " кадр.")
        : ref.folder;
      b.append(t, small);
    }
  }
  rpc<string>("root")
    .then((r) => {
      root = r;
      list();
    })
    .catch(notify);
  list();
  const check = () =>
    !api.changed() ||
    confirm(
      tr("Discard unsaved changes?", "Оставить изменения без сохранения?"),
    );
  async function save(copy = false, create = false, reset = false) {
    api.stop();
    let ref = copy || create ? undefined : current;
    if (!ref) {
      const fields = await projectForm(
        root,
        current?.name ?? tr("Untitled", "Мой проект"),
        current?.folder ?? options.folder,
        create,
      );
      if (!fields) return;
      if (reset) {
        if (!check()) return;
        await api.fresh();
        identify();
        api.clean();
        home.hidden = false;
      }
      ref = { ...fields, rev: "" };
    }
    const doc = api.doc();
    const { rev } = await rpc<{ rev: string }>(ref.rev ? "save" : "new", {
      ...ref,
      doc,
    });
    const thumbnail = document.createElement("canvas");
    thumbnail.width = 320;
    thumbnail.height = 164;
    let thumb = ref.thumb;
    {
      const { scene } = await import("./stage");
      scene.render();
      thumbnail
        .getContext("2d")!
        .drawImage(
          document.querySelector<HTMLCanvasElement>("#view canvas")!,
          0,
          0,
          320,
          164,
        );
      thumb = thumbnail.toDataURL("image/jpeg", 0.8);
    }
    identify({
      ...ref,
      rev,
      updated: Date.now(),
      bones: api.bones(),
      frames: (doc as { end?: number; state?: { end: number } }).state?.end,
      thumb,
    });
    home.hidden = true;
    if (JSON.stringify(api.doc()) === JSON.stringify(doc)) api.clean();
    notify(tr("Saved · ", "Сохранено · ") + full(root, ref.folder, ref.name));
  }
  async function rename() {
    if (!current) return save();
    const fields = await ask(
      "Переименовать проект",
      { Имя: current.name },
      "Изменится имя файла на диске.",
    );
    if (!fields || current.name === fields["Имя"]) return;
    await rpc("rename", { ...current, to: fields["Имя"] });
    const old = current;
    localStorage.setItem(
      "recent-v1",
      JSON.stringify(recent().filter((r) => !same(r, old))),
    );
    identify({ ...current, name: fields["Имя"] });
  }
  el("save").onclick = () => guarded(() => save());
  el("projectName").onclick = () => guarded(rename);
  el("newProject").onclick = () => guarded(() => save(false, true));
  el("newFromEditor").onclick = () =>
    guarded(async () => {
      await save(false, true, true);
    });
  el("demo").onclick = () => (home.hidden = true);
  el("openStart").onclick = () => el("open").click();
  el("startImport").onclick = () => el("import").click();
  el("recover").onclick = () =>
    guarded(async () => {
      const d = await get<T>("echo");
      if (!d)
        throw Error(tr("No recovery copy found", "Нет сохранённой автокопии"));
      await api.open(d);
      identify();
      home.hidden = true;
      notify(
        tr(
          "Recovered. Save under a new name.",
          "Восстановлено. Сохраните проект под новым именем.",
        ),
      );
    });
  el("guide").onclick = () =>
    guarded(async () => {
      const content = await rpc<string>("docs");
      const d = dialog("PoseFuse");
      button("Закрыть", () => d.close(), d);
      const pre = document.createElement("pre");
      pre.textContent = content;
      d.append(pre);
    });
  el("home").onclick = () =>
    guarded(async () => {
      if (!check()) return;
      api.stop();
      await api.fresh();
      identify();
      api.clean();
      home.hidden = false;
      el("notice").textContent = "";
      list();
    });
  el("more").onclick = () => {
    const d = dialog("Проект");
    const box = document.createElement("div");
    box.className = "options";
    d.append(box);
    for (const [text, fn] of [
      ["Создать проект", () => el("newFromEditor").click()],
      ["Открыть", () => el("open").click()],
      ["Сохранить", () => el("save").click()],
      ["Импорт GLB / GLTF", () => el("import").click()],
      ["Клип скелета", () => el("publish").click()],
      ["Сцена GLB", () => el("export").click()],
      ["Клипы", () => el("catalog").click()],
      ["Сохранить как…", () => guarded(() => save(true))],
      ["Скачать копию JSON", () => el("download").click()],
      ["Переименовать", () => guarded(rename)],
      [
        tr("Clear animation…", "Очистить анимацию…"),
        () => document.dispatchEvent(new Event("clear-animation")),
      ],
      ["Закрыть проект", () => el("home").click()],
    ] as const)
      button(
        text,
        () => {
          d.close();
          fn();
        },
        box,
      );
    for (const cmd of tools())
      button(
        cmd.title,
        () => {
          d.close();
          cmd.run();
        },
        box,
      );
    button("Назад", () => d.close(), box);
  };
  return {
    entered: (external = false) => {
      home.hidden = true;
      if (external) identify();
    },
    stash: async () => {
      await set("echo", api.doc());
      localStorage.setItem("pf-backup", String(Date.now()));
      translate();
    },
  };
}
