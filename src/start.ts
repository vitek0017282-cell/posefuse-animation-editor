const clipPath = new URLSearchParams(location.search).get("play");
if (clipPath)
  import("./game/preview")
    .then((m) => m.preview(clipPath))
    .catch((e) => (document.body.textContent = String(e)));
else
  import("./main").catch((e) => {
    console.error(e);
    document.getElementById("notice")!.textContent =
      "Ошибка запуска. Перезапустите PoseFuse и проверьте поддержку WebGL.";
  });
export {};
