import { live, livePanel } from "./live";
import { tr } from "./studio";
import { el, button, dialog, row, label } from "./ui";
import { permissions, revoke } from "./plugins";
import { orbit, quality } from "./stage";
import { language } from "./translate";
const defaults = {
  live: false,
  language: "en",
  theme: "night",
  zoom: "100",
  quality: "1",
  fps: "60",
  sensitivity: "100",
  autosave: "20",
  folder: "Personal",
  alerts: true,
  left: true,
  right: true,
  smooth: "100",
};
export const options: typeof defaults = {
  ...defaults,
  ...JSON.parse(localStorage.getItem("kf-settings") || "{}"),
};
type Key = keyof typeof defaults;
function apply() {
  const root = document.documentElement;
  root.dataset.theme = options.theme;
  root.style.setProperty("--zoom", String(+options.zoom / 100));
  quality(+options.quality, +options.fps);
  orbit.angularSensibilityX = orbit.angularSensibilityY =
    100000 / +options.sensitivity;
  document.querySelector("aside")!.hidden = !options.left;
  el("props").hidden = !options.right;
  localStorage.setItem("kf-settings", JSON.stringify(options));
  language(options.language);
  live(options.live === true);
  for (const lang of ["en", "ru"]) {
    el(lang).setAttribute("aria-pressed", String(options.language === lang));
    el(lang).onclick = () => {
      options.language = lang;
      apply();
    };
  }
  document.dispatchEvent(new Event("pf-language"));
}
export function initSettings() {
  apply();
  for (const k of ["left", "right"] as const)
    el(k).onclick = () => {
      options[k] = !options[k];
      apply();
    };
  document.addEventListener("live-settings", () => settings(4));
  el("prefs").onclick = el("preferences").onclick = () => settings();
}
const groups = [
  "Интерфейс",
  "3D и камера",
  "Проекты",
  "Плагины и согласия",
  "Интеграции",
];
function settings(initial = 0) {
  const d = dialog("Настройки");
  d.className = "settings";
  const bar = row(d),
    search = document.createElement("input");
  search.placeholder = "Найти настройку…";
  bar.append(search);
  button(
    "Сбросить",
    () => {
      if (
        confirm(
          tr(
            "Reset preferences and revoke permissions?",
            "Сбросить настройки и отозвать согласия?",
          ),
        )
      ) {
        revoke();
        Object.assign(options, defaults);
        apply();
        d.close();
        settings();
      }
    },
    bar,
  );
  button("Готово", () => d.close(), bar);
  const split = document.createElement("div"),
    tabs = document.createElement("div"),
    content = document.createElement("article");
  split.className = "split";
  tabs.className = "categories";
  d.append(split);
  split.append(tabs, content);
  let group = initial;
  function show() {
    const query = search.value.toLowerCase();
    content.replaceChildren();
    Array.from(tabs.children).forEach((c, i) =>
      c.classList.toggle("on", group === i && !query),
    );
    for (let i = 0; i < groups.length; i++) {
      if (!query && group !== i) continue;
      const panel = document.createElement("div"),
        h = document.createElement("h3");
      h.textContent = groups[i];
      panel.append(h);
      function setting(
        k: Key,
        title: string,
        choices?: Record<string, string>,
      ) {
        const control = document.createElement(choices ? "select" : "input") as
          HTMLInputElement | HTMLSelectElement;
        if (control instanceof HTMLSelectElement)
          for (const [v, t] of Object.entries(choices!))
            control.add(new Option(t, v));
        else if (typeof defaults[k] === "boolean") {
          control.type = "checkbox";
          control.checked = !!options[k];
        }
        control.value = String(options[k]);
        control.id = "opt-" + k;
        label(title, control, panel);
        control.onchange = () => {
          if (
            k === "folder" &&
            !/^[\p{L}\p{N}_ -]{1,72}$/u.test(control.value.trim())
          ) {
            control.value = options.folder;
            alert(tr("Enter a folder name", "Укажите имя подпапки"));
            return;
          }
          Object.assign(options, {
            [k]:
              control instanceof HTMLInputElement && control.type === "checkbox"
                ? control.checked
                : control.value.trim(),
          });
          apply();
        };
      }
      if (i === 0) {
        setting("language", "Язык", { ru: "Русский", en: "English" });
        setting("theme", "Тема и контраст", {
          night: "Графит",
          steel: "Север",
          contrast: "Высокий контраст",
        });
        setting("zoom", "Масштаб интерфейса", {
          80: "80%",
          90: "90%",
          100: "100%",
          110: "110%",
          125: "125%",
          150: "150%",
        });
        setting("left", "Иерархия");
        setting("right", "Свойства");
      } else if (i === 1) {
        setting("quality", "Разрешение 3D", {
          1: "100%",
          1.5: "67%",
          2: "50%",
        });
        setting("fps", "Частота предпросмотра", {
          24: "24 FPS",
          30: "30 FPS",
          60: "60 FPS",
          120: "120 FPS",
          0: "Без ограничения",
        });
        setting("sensitivity", "Чувствительность камеры", {
          50: "50%",
          100: "100%",
          150: "150%",
          200: "200%",
        });
        setting("smooth", "Сглаживание новых проектов", {
          0: "0%",
          25: "25%",
          50: "50%",
          75: "75%",
          100: "100%",
        });
      } else if (i === 2) {
        setting("autosave", "Автосохранение", {
          0: "Выкл.",
          10: "10 с",
          20: "20 с",
          60: "60 с",
          120: "120 с",
        });
        setting("folder", "Подпапка проектов");
        setting("alerts", "Уведомления об автокопии");
      } else if (i === 3) permissions(panel);
      else
        livePanel(panel, options.live, (value) => {
          options.live = value;
          localStorage.setItem("kf-settings", JSON.stringify(options));
          live(value);
        });
      content.append(panel);
    }
    if (query)
      queueMicrotask(() => {
        for (const panel of content.children) {
          if (!panel.textContent?.toLowerCase().includes(query))
            (panel as HTMLElement).hidden = true;
        }
      });
  }
  groups.forEach((name, i) =>
    button(
      name,
      () => {
        group = i;
        search.value = "";
        show();
      },
      tabs,
    ),
  );
  search.oninput = show;
  show();
}
