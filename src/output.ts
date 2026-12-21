import { Camera, FileBox, Film, PackagePlus, Upload, Waypoints } from "lucide";
import { button, dialog, icon, label } from "./ui";
import { orbit, $, input, say } from "./stage";
import { tracks, tl, end } from "./timeline";
import { tr } from "./studio";
import type { Asset } from "./io";
import type { film } from "./film";
function choice(
  host: HTMLElement,
  id: string,
  title: string,
  values: string[][],
) {
  const s = document.createElement("select");
  s.id = id;
  for (const [key, text] of values) s.add(new Option(text, key));
  label(title, s, host);
  return s;
}
function action(
  host: HTMLElement,
  id: string,
  shape: typeof Camera,
  text: string,
  note: string,
  fn: () => void,
) {
  const b = button(text, fn, host);
  b.id = id;
  b.title = note;
  icon(b, shape);
  return b;
}
export function outputs(
  doc: () => Parameters<typeof film>[0],
  stop: () => void,
  send: () => Promise<unknown>,
  add: (a: Asset) => Promise<void>,
) {
  const bar = document.querySelector<HTMLElement>("header > div:last-child")!;
  const open = action(
    bar,
    "output",
    Upload,
    "",
    tr("Export", "Экспорт"),
    () => {
      stop();
      const d = dialog(tr("Export", "Экспорт"));
      d.className = "delivery";
      const summary = document.createElement("p");
      summary.textContent =
        input("clipname").value +
        "   /   " +
        tracks.base.length +
        tr(" keys", " ключ.") +
        "   /   " +
        (end() / 60).toFixed(2) +
        " s";
      d.append(summary);
      function item(
        id: string,
        shape: typeof Camera,
        title: string,
        note: string,
        fn: () => void,
      ) {
        const b = action(d, id, shape, title, note, () => {
          d.close();
          fn();
        });
        const small = document.createElement("small");
        small.textContent = note;
        b.append(small);
        b.disabled = tracks.base.length < 2;
      }
      item(
        "stageGLB",
        FileBox,
        tr("Game scene · GLB", "Игровая сцена · GLB"),
        tr(
          "Character and props  /  game/exports  /  MCP",
          "Персонаж и предметы  /  game/exports  /  MCP",
        ),
        () => void send(),
      );
      item(
        "stageClip",
        Waypoints,
        tr("Skeletal clip · JSON", "Клип скелета · JSON"),
        tr(
          "Select a bone first  /  game/animations  /  MCP",
          "Сначала выберите кость  /  game/animations  /  MCP",
        ),
        () => $("publish").click(),
      );
      item(
        "stageMovie",
        Film,
        tr("Render video", "Рендер видео"),
        tr(
          "Camera, resolution and frame rate",
          "Камера, разрешение и частота кадров",
        ),
        movie,
      );
      if (tracks.base.length < 2)
        summary.textContent = tr(
          "Save at least two poses with Space",
          "Запишите минимум две позы пробелом",
        );
      button(tr("Close", "Закрыть"), () => d.close(), d);
    },
  );
  const make = action(
    document.querySelector("aside")!,
    "makeProp",
    PackagePlus,
    "",
    "",
    () => {
      stop();
      const d = dialog(tr("Create prop", "Создать предмет"));
      d.className = "shoot";
      const name = document.createElement("input");
      name.value = "Prop_" + doc().models.length;
      name.maxLength = 32;
      label(tr("Name", "Имя"), name, d);
      const shape = choice(d, "shape", tr("Shape", "Форма"), [
        ["box", tr("Box", "Коробка")],
        ["cylinder", tr("Cylinder", "Цилиндр")],
        ["sphere", tr("Sphere", "Шар")],
      ]);
      const color = document.createElement("input");
      color.type = "color";
      color.value = "#ed995e";
      label(tr("Color", "Цвет"), color, d);
      const size = document.createElement("input");
      size.type = "number";
      size.value = "0.32";
      size.step = ".01";
      size.min = ".01";
      size.max = "20";
      label(tr("Size · m", "Размер · м"), size, d);
      const note = document.createElement("p");
      note.textContent = tr(
        "Adding a model resets undo history.",
        "Добавление модели сбрасывает историю отмены.",
      );
      d.append(note);
      const go = button(
        tr("Add to scene", "Добавить в сцену"),
        async () => {
          if (
            !/^[\p{L}\p{N}_-]{1,32}$/u.test(name.value) ||
            !(+size.value >= 0.01 && +size.value <= 20)
          ) {
            note.textContent = tr(
              "Check name and size",
              "Проверьте имя и размер",
            );
            return;
          }
          go.disabled = true;
          try {
            const { prop } = await import("./film");
            await add(
              await prop(shape.value, color.value, +size.value, name.value),
            );
            d.close();
          } catch (e) {
            note.textContent = String(e);
            go.disabled = false;
          }
        },
        d,
      );
      go.className = "primary";
      button(tr("Cancel", "Отмена"), () => d.close(), d);
    },
  );
  document.querySelector("aside h3")!.append(make);
  const cam = action($("view"), "shot", Camera, "", "", () => {
    const d = dialog(tr("Camera", "Камера"));
    d.className = "shoot";
    for (const [text, a, b] of [
      [tr("Front", "Спереди"), Math.PI / 2, Math.PI / 2],
      [tr("Side", "Сбоку"), 0, Math.PI / 2],
      [tr("Three-quarter", "Три четверти"), 0.84, 1.27],
      [tr("Top", "Сверху"), Math.PI / 2, 0.02],
    ] as const)
      button(
        text,
        () => {
          const start = performance.now(),
            alpha = orbit.alpha,
            beta = orbit.beta;
          const angle = Math.atan2(Math.sin(a - alpha), Math.cos(a - alpha));
          function move(now: number) {
            const t = matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 1
              : Math.min(1, Math.max(0, (now - start) / 230));
            const v = 1 - (1 - t) ** 4;
            orbit.alpha = alpha + angle * v;
            orbit.beta = beta + (b - beta) * v;
            if (t < 1) requestAnimationFrame(move);
          }
          requestAnimationFrame(move);
          d.close();
        },
        d,
      );
    const lens = document.createElement("input");
    lens.type = "range";
    lens.min = "20";
    lens.max = "95";
    lens.value = String((orbit.fov * 180) / Math.PI);
    lens.oninput = () => (orbit.fov = (+lens.value * Math.PI) / 180);
    label(tr("Field of view", "Угол обзора"), lens, d);
    button(tr("Done", "Готово"), () => d.close(), d);
  });
  function lang() {
    for (const [b, text] of [
      [cam, tr("Camera", "Камера")],
      [open, tr("Export", "Экспорт")],
      [make, tr("Create prop", "Создать предмет")],
    ] as const) {
      b.title = text;
      b.setAttribute("aria-label", text);
      if (b === open) {
        b.querySelector("span")?.remove();
        const t = document.createElement("span");
        t.textContent = text;
        b.append(t);
      }
    }
  }
  lang();
  document.addEventListener("pf-language", lang);
  function movie() {
    const d = dialog(tr("Render video", "Рендер видео"));
    d.className = "shoot";
    const view = choice(d, "movieCamera", tr("Camera", "Камера"), [
      ["orbit", tr("Current view", "Текущий ракурс")],
      ["turn", tr("Orbit 360°", "Облёт 360°")],
      ["fps", tr("First person", "От первого лица")],
    ]);
    const width = choice(d, "movieSize", tr("Resolution", "Разрешение"), [
      ["1920", "1920 × 1080"],
      ["1280", "1280 × 720"],
      ["640", "640 × 360"],
    ]);
    const fps = choice(d, "movieRate", tr("Frame rate", "Частота"), [
      ["30", "30 FPS"],
      ["60", "60 FPS"],
      ["24", "24 FPS"],
    ]);
    const ground = document.createElement("input");
    ground.type = "checkbox";
    ground.checked = true;
    label(tr("Studio floor and shadows", "Пол и тени"), ground, d);
    const progress = document.createElement("progress");
    progress.value = 0;
    const info = document.createElement("p");
    info.textContent = tr(
      "MP4 or WebM depending on the available encoder. No audio.",
      "MP4 или WebM в зависимости от кодера. Без звука.",
    );
    d.append(progress, info);
    const controller = new AbortController();
    d.addEventListener("close", () => controller.abort());
    const go = button(
      tr("Start render", "Начать рендер"),
      async () => {
        go.disabled = true;
        info.textContent = tr("Preparing scene…", "Подготовка сцены…");
        try {
          const { film } = await import("./film");
          const out = await film(
            doc(),
            +width.value,
            +fps.value,
            view.value,
            ground.checked,
            controller.signal,
            (p, m) => {
              progress.value = p;
              info.textContent = Math.round(p * 100) + "% · " + m;
            },
          );
          const a = document.createElement("a");
          a.download = input("clipname").value + "." + out.extension;
          a.href = URL.createObjectURL(out.blob);
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          say(tr("Rendered · ", "Готово · ") + a.download + " · " + out.mode);
          d.close();
        } catch (e) {
          info.textContent = String(e);
          go.disabled = false;
        }
      },
      d,
    );
    go.id = "renderVideo";
    go.className = "primary";
    button(tr("Cancel", "Отмена"), () => d.close(), d);
  }
}
