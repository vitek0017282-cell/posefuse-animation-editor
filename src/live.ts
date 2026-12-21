import { tr } from "./studio";
import { button, el } from "./ui";
type Request = {
  id: string;
  method: string;
  args: Record<string, unknown>;
  client: string;
  expires: number;
};
let action: (method: string, args: Record<string, unknown>) => Promise<unknown>;
let socket: WebSocket | undefined,
  ready = false,
  active = false,
  client = "",
  last = "",
  retry = 0;
export function initLive(handler: typeof action, open: () => void) {
  action = handler;
  const b = button("MCP", open);
  b.id = "liveBadge";
  b.hidden = true;
  el("more").after(b);
}
function paint() {
  const badge = el("liveBadge");
  badge.hidden = !active;
  badge.dataset.state = ready ? "ready" : "waiting";
  badge.title = client || tr("Live MCP settings", "Настройки MCP");
  const status = el("liveStatus");
  if (!status) return;
  status.dataset.state = active ? (ready ? "ready" : "waiting") : "off";
  status.textContent = !active
    ? tr("Off", "Выключено")
    : !ready
      ? tr("Waiting for editor connection", "Ожидание связи с редактором")
      : client
        ? tr("Last call · ", "Последний запрос · ") + client + " · " + last
        : tr("Ready · waiting for an agent", "Готово · ожидаю запрос агента");
}
export function live(enabled: boolean) {
  if (active === enabled) return;
  active = enabled;
  client = last = "";
  ready = false;
  clearTimeout(retry);
  socket?.close();
  socket = undefined;
  paint();
  if (!active) return;
  function connect() {
    const ws = new WebSocket("ws://" + location.host + "/__posefuse/live");
    socket = ws;
    ws.onmessage = async (event) => {
      if (socket !== ws || !active) return;
      const data = JSON.parse(event.data);
      if (data.ready) {
        ready = true;
        paint();
        return;
      }
      const { id, method, args, expires, client: who } = data as Request;
      client = who;
      last = method;
      paint();
      try {
        if (Date.now() > expires) throw Error("Expired request");
        if (
          localStorage.getItem("pf-readonly") === "yes" &&
          !/^(get_|inspect_|sample_|capture_|list_|validate_)/.test(method)
        )
          throw Error("Read-only mode");
        const result = await action(method, args);
        if (ws.readyState === 1) ws.send(JSON.stringify({ id, result }));
      } catch (e) {
        if (ws.readyState === 1)
          ws.send(
            JSON.stringify({
              id,
              error: e instanceof Error ? e.message : String(e),
            }),
          );
      }
    };
    ws.onclose = () => {
      if (socket !== ws || !active) return;
      ready = false;
      client = "";
      paint();
      retry = window.setTimeout(connect, 2500);
    };
  }
  connect();
}
export function livePanel(
  panel: HTMLElement,
  enabled: boolean,
  onChange: (value: boolean) => void,
) {
  const box = document.createElement("section");
  box.className = "livePanel";
  panel.append(box);
  const head = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = tr("Live MCP", "MCP в редакторе");
  const toggle = button("", () => {
    enabled = !enabled;
    toggle.setAttribute("aria-checked", String(enabled));
    onChange(enabled);
    paint();
  });
  toggle.id = "liveSwitch";
  toggle.setAttribute("role", "switch");
  toggle.setAttribute("aria-label", title.textContent);
  toggle.setAttribute("aria-checked", String(enabled));
  head.append(title, toggle);
  const status = document.createElement("output");
  status.id = "liveStatus";
  status.setAttribute("aria-live", "polite");
  const details = document.createElement("p");
  details.textContent = tr(
    "Local agents can inspect the viewport, edit keys and export the open scene. Undo a batch with Ctrl+Z. Offline export tools stay available.",
    "Локальные агенты смогут видеть 3D-сцену, менять ключи и экспортировать клипы. Ctrl+Z отменяет всю правку. Доступ к готовым экспортам работает отдельно.",
  );
  const prompt = document.createElement("textarea");
  prompt.rows = 4;
  prompt.setAttribute("aria-label", tr("Prompt for agent", "Команда агенту"));
  prompt.value = tr(
    "Connect to posefuse MCP. Call get_scene, inspect the rig and motion library. Create a smooth 2-second greeting with anticipation and follow-through. Preserve existing keys. Check the motion with preview_motion and capture_view.",
    "Подключись к MCP posefuse. Вызови get_scene, изучи скелет и библиотеку движений. Сделай плавное приветствие рукой за 2 секунды с подготовкой и мягкой остановкой. Сохрани мои ключи. Сравни 4 кадра через capture_view и запусти preview_motion.",
  );
  const copy = button(tr("Copy prompt", "Скопировать команду"), async () => {
    try {
      await navigator.clipboard.writeText(prompt.value);
      copy.textContent = tr("Copied", "Скопировано");
      if (active && el("welcome").hidden) {
        panel.closest("dialog")?.close();
        el("status").textContent = tr(
          "Paste into Codex or Claude Code",
          "Вставьте команду в Codex или Claude Code",
        );
      }
    } catch {
      prompt.select();
      copy.textContent = tr("Press Ctrl+C", "Нажмите Ctrl+C");
    }
  });
  prompt.oninput = () =>
    (copy.textContent = tr("Copy prompt", "Скопировать команду"));
  copy.className = "primary";
  copy.id = "copyLive";
  const help = document.createElement("p");
  help.textContent = tr(
    "Open a project, close Settings and paste into Codex or Claude Code in PoseFuse. Approve posefuse once if asked. Restart an older chat to refresh its tools.",
    "Откройте проект, закройте настройки и вставьте команду в Codex или Claude Code в PoseFuse. Если клиент попросит, разрешите posefuse. Для обновления списка инструментов откройте новый чат.",
  );
  const ro = document.createElement("input");
  ro.type = "checkbox";
  ro.checked = localStorage.getItem("pf-readonly") === "yes";
  ro.onchange = () =>
    localStorage.setItem("pf-readonly", ro.checked ? "yes" : "no");
  const label = document.createElement("label");
  label.append(ro, tr("Read-only scene", "Только чтение сцены"));
  box.append(head, status, label, details, prompt, copy, help);
  queueMicrotask(paint);
}
