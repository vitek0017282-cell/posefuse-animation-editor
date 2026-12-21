import { $ } from "./stage";
const dialog = document.createElement("dialog");
document.body.append(dialog);
const close = document.createElement("button");
close.textContent = "Закрыть";
close.onclick = () => dialog.close();
export async function catalog() {
  dialog.replaceChildren(close);
  dialog.showModal();
  const files: string[] = await (await fetch("/__echo/clips")).json();
  if (!files.length) dialog.append("  Пока нет клипов");
  for (const file of files) {
    const b = document.createElement("button");
    b.textContent = "▶ " + file.slice("game/animations/".length);
    b.onclick = () => {
      const frame = document.createElement("iframe");
      frame.src = "/?play=" + encodeURIComponent(file);
      frame.title = file;
      dialog.replaceChildren(close, frame);
    };
    dialog.append(b);
  }
}
dialog.onclose = () => dialog.replaceChildren();
$("catalog").onclick = () => catalog().catch((e) => dialog.append(String(e)));
