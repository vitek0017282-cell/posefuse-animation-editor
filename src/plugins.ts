import { tr } from "./studio";
import { button, rpc, notify } from "./ui";
interface Command {
  title: string;
  type: "timeline.hold";
  frames: number;
}
interface Plugin {
  file: string;
  hash: string;
  manifest: {
    name: string;
    description: string;
    author: string;
    version: string;
    api: number;
    keyframeMajor: number;
    capabilities: string[];
    commands: Command[];
  };
}
const plugins: Plugin[] = [];
const issues: string[] = [];
const key = (p: Plugin) => "grant:" + p.file;
const active = (p: Plugin) => localStorage.getItem(key(p)) === p.hash;
function log(message: string) {
  const entries = JSON.parse(localStorage.pluginLog || "[]") as string[];
  localStorage.pluginLog = JSON.stringify(
    [new Date().toISOString() + " " + message, ...entries].slice(0, 25),
  );
}
let hold: (frames: number) => void;
export async function initPlugins(handler: typeof hold) {
  hold = handler;
  try {
    for (const p of await rpc<Plugin[]>("plugins")) {
      const m = p.manifest;
      try {
        if (
          !m ||
          ![m.name, m.author, m.version, m.description].every(
            (v) => typeof v === "string" && v.trim(),
          )
        )
          throw Error("Манифест повреждён");
        if (m.api !== 1 || m.keyframeMajor !== 1)
          throw Error("Несовместимая версия PoseFuse или API");
        if (
          !Array.isArray(m.capabilities) ||
          m.capabilities.length !== 1 ||
          m.capabilities[0] !== "timeline.hold"
        )
          throw Error("Возможности не разрешены");
        if (
          !Array.isArray(m.commands) ||
          !m.commands.length ||
          m.commands.some(
            (c) =>
              c.type !== "timeline.hold" ||
              typeof c.title !== "string" ||
              !Number.isInteger(c.frames) ||
              c.frames < 1 ||
              c.frames > 600,
          )
        )
          throw Error("Неверная команда");
        plugins.push(p);
      } catch (e) {
        issues.push(p.file + " · " + String(e));
        log(issues.at(-1)!);
      }
    }
  } catch {
    issues.push("Каталог плагинов недоступен");
    log(issues[0]);
  }
}
export function tools() {
  return plugins.filter(active).flatMap((p) =>
    p.manifest.commands.map((c) => ({
      title: p.manifest.name + " / " + c.title,
      run: () => {
        if (!active(p)) return;
        try {
          hold(c.frames);
        } catch (e) {
          log(p.file + " · " + String(e));
          notify(e);
        }
      },
    })),
  );
}
export function permissions(parent: HTMLElement) {
  for (const p of plugins) {
    const m = p.manifest;
    const desc = document.createElement("p");
    desc.textContent =
      m.name +
      " · " +
      m.version +
      " · " +
      m.author +
      "\n" +
      m.description +
      tr(
        "\nReads the pose and inserts keys. No network, file or process access.",
        "\nДоступ: чтение позы и добавление ключей. Нет доступа к сети, файлам и процессам.",
      );
    parent.append(desc);
    const b = button(
      "",
      () => {
        if (active(p)) localStorage.removeItem(key(p));
        else if (
          confirm(
            m.name +
              " · " +
              m.author +
              tr(
                "\nAllow reading poses and inserting keys on request? No network, file or process access.",
                "\nРазрешить читать текущую позу и добавлять ключи по вашей команде?\nНет доступа к файлам, сети и запуску программ.",
              ),
          )
        )
          localStorage.setItem(key(p), p.hash);
        update();
      },
      parent,
    );
    function update() {
      b.textContent = active(p)
        ? "Отключить и отозвать согласие"
        : "Включить плагин";
    }
    update();
  }
  const errors = document.createElement("pre");
  errors.textContent = [
    ...issues,
    ...JSON.parse(localStorage.pluginLog || "[]"),
  ].join("\n");
  parent.append(errors);
}
export function revoke() {
  plugins.forEach((p) => localStorage.removeItem(key(p)));
}
