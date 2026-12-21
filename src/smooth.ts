import { dialog, button, label, row, el } from "./ui";
import { tl, ease } from "./timeline";
import { curve } from "./animation";
export let amount = 1;
export function strength(value: number) {
  amount = value;
  el("curve").textContent = Math.round(value * 100) + "%";
}
export function smoothing(
  change: () => void,
  seek: (n: number) => void,
  stop: () => void,
  preserve: () => () => void,
) {
  el("curve").onclick = () => {
    stop();
    const restore = preserve();
    const initial = amount,
      mode = ease(),
      time = tl.t;
    const d = dialog("Сглаживание переходов"),
      select = el("ease").cloneNode(true) as HTMLSelectElement;
    select.id = "previewEase";
    select.selectedIndex = mode;
    label("Кривая", select, d);
    const slider = document.createElement("input");
    slider.type = "range";
    slider.value = String(Math.round(amount * 100));
    slider.id = "intensity";
    const value = document.createElement("output");
    label("Интенсивность", slider, d).append(value);
    const graph = document.createElement("canvas");
    graph.width = 360;
    graph.height = 108;
    graph.style.cssText =
      "display:block;width:360px;height:108px;background:#12151e;border-radius:8px";
    d.append(graph);
    const hint = document.createElement("p");
    d.append(hint);
    function show() {
      const n = select.selectedIndex;
      (el("ease") as HTMLSelectElement).selectedIndex = n;
      strength(+slider.value / 100);
      value.textContent = slider.value + "%";
      const ctx = graph.getContext("2d")!;
      ctx.clearRect(0, 0, 360, 108);
      for (const index of [1, n]) {
        ctx.beginPath();
        ctx.strokeStyle = index === n ? "#defb78" : "#61657b";
        ctx.lineWidth = 2;
        for (let i = 0; i <= 330; i++)
          ctx.lineTo(15 + i, 96 - 84 * curve(i / 330, index, amount));
        ctx.stroke();
      }
      hint.textContent =
        [
          "Замедление у обоих ключей",
          "Равномерное движение",
          "Медленный старт",
          "Мягкая остановка",
        ][n] + " · 0% = линейно. Ключи сохраняются.";
    }
    slider.oninput = show;
    select.onchange = show;
    show();
    const buttons = row(d);
    let accepted = false;
    button(
      "Сброс",
      () => {
        select.selectedIndex = 0;
        slider.value = "100";
        show();
      },
      buttons,
    );
    button("Предпросмотр", () => el("play").click(), buttons).disabled =
      tl.keys.length < 2;
    button("Отмена", () => d.close(), buttons);
    button(
      "Применить",
      () => {
        accepted = true;
        d.close();
      },
      buttons,
    ).className = "primary";
    d.addEventListener("close", () => {
      stop();
      strength(initial);
      (el("ease") as HTMLSelectElement).selectedIndex = mode;
      seek(time);
      restore();
      if (accepted) {
        change();
        show();
      }
    });
  };
}
