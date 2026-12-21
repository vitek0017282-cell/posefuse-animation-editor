// Translate the application chrome only. Never modify imported names, paths or user input.
const pairs: Record<string, string> = {
  Файл: "File",
  Позинг: "Posing",
  Анимация: "Animation",
  "Анимации модели": "Model animations",
  "Без имени": "Untitled",
  "Имя клипа": "Clip name",
  "Загрузка инструментов…": "Loading tools…",
  "Проект и расширения": "File and extensions",
  "Восстановить работу": "Recover work",
  "Кадр назад": "Previous frame",
  "Кадр вперёд": "Next frame",
  Зациклить: "Loop",
  Сглаживание: "Smoothing",
  "Тянуть мышью · D": "Drag · D",
  Перемещение: "Move",
  Вращение: "Rotate",
  "Отменить · Ctrl+Z": "Undo · Ctrl+Z",
  "Повторить · Ctrl+Y": "Redo · Ctrl+Y",
  "Воспроизведение · Enter": "Play / pause · Enter",
  "От первого лица": "First person",
  "Только кости одного персонажа": "One skeleton only",
  "Вся сцена с движением предметов": "Scene with animated props",
  "Следующий ключ · Shift+→": "Next key · Shift+→",
  "Предыдущий ключ · Shift+←": "Previous key · Shift+←",
  "Сохранить позу": "Key pose",
  Приблизить: "Zoom in",
  Отдалить: "Zoom out",
  "Тяните объект · Shift + клик добавляет · Alt + ЛКМ вращает камеру":
    "Drag to pose · Shift + click to add · Alt + drag to orbit",
  "G · сдвиг   R · поворот   S · масштаб   D · тянуть":
    "G · move   R · rotate   S · scale   D · drag",
  "Выберите конечную кость с двумя родительскими суставами":
    "Select a joint with two parents",
  "Кривая перехода": "Transition curve",
  "Пауза в позе": "Hold pose",
  "Изменится имя файла на диске.": "The file will be renamed on disk.",
  "Замедление у обоих ключей · 0% = линейно. Ключи сохраняются.":
    "Ease both ends · 0% is linear. Keys stay unchanged.",
  "Равномерное движение · 0% = линейно. Ключи сохраняются.":
    "Constant speed · Keys stay unchanged.",
  "Медленный старт · 0% = линейно. Ключи сохраняются.":
    "Slow start · 0% is linear. Keys stay unchanged.",
  "Мягкая остановка · 0% = линейно. Ключи сохраняются.":
    "Soft stop · 0% is linear. Keys stay unchanged.",
  "10 с": "10 s",
  "20 с": "20 s",
  "60 с": "60 s",
  "120 с": "120 s",
  "MCP · локальный сервер posefuse запускается клиентом через stdio. Экспортируйте GLB или клип и вызовите list_exports. Инструкция в MCP.md.":
    "MCP · Your client starts posefuse over stdio. Export a GLB or clip and call list_exports. See MCP.md.",
  "Коэффициент размера и поворот вокруг вертикальной оси. 1 = исходный размер.":
    "Scale factor and vertical rotation. 1 preserves the original size.",
  "Открыть проект": "Open project",
  Включить: "Enable",
  Тянуть: "Drag",
  "Клип скелета": "Save rig clip",
  "Сцена GLB": "Scene GLB",
  "Создать проект": "New project",
  Открыть: "Open",
  "Студия движения": "Motion studio",
  "Создавайте позы, соединяйте их в анимацию и проверяйте результат в 3D.":
    "Pose a character, animate it and review the motion in 3D.",
  "Быстрый старт": "Quick start",
  "Недавние проекты": "Recent projects",
  "Здесь появятся ваши сохранённые проекты": "Saved projects will appear here",
  Настройки: "Settings",
  Руководство: "Guide",
  "Персонаж Hero": "Hero character",
  "Импорт GLB / GLTF": "Import GLB / GLTF",

  Импорт: "Import",
  Клипы: "Clips",
  Сохранить: "Save",
  "Сохранить анимацию": "Save animation",
  Сцена: "Scene",
  Свойства: "Properties",
  Скелет: "Skeleton",
  Силуэты: "Ghosts",
  Локально: "Local",
  Глобально: "World",
  "Поза · Пробел": "Pose · Space",
  Шаг: "Step",
  Конец: "End",
  Плавно: "Smooth",
  Линейно: "Linear",
  Разгон: "Ease in",
  Торможение: "Ease out",
  ПЕРСПЕКТИВА: "PERSPECTIVE",
  "ЛКМ · орбита　 ПКМ · сдвиг　 F · фокус":
    "LMB · orbit   RMB · pan   F · focus",
  Сдвиг: "Position",
  Размер: "Scale",
  "Угол °": "Angle °",
  Кисть: "Hand",
  "Вся кисть": "Hand curl",
  Большой: "Thumb",
  Указательный: "Index",
  Средний: "Middle",
  Безымянный: "Ring",
  Мизинец: "Little",
  Ладонь: "Open palm",
  Кулак: "Fist",
  Свободно: "Relax",
  Пистолет: "Pistol",
  Винтовка: "Rifle",
  "Соседние позы": "Onion skinning",
  "Предыдущая поза": "Previous pose",
  "Следующая поза": "Next pose",
  Непрозрачность: "Opacity",
  "Камера FPS": "FPS camera",
  Наклон: "Pitch",
  Поворот: "Yaw",
  Интерфейс: "Interface",
  Язык: "Language",
  "Тема и контраст": "Theme and contrast",
  "3D и камера": "3D and camera",
  "Масштаб интерфейса": "UI scale",
  Проекты: "Projects",
  "Плагины и согласия": "Plugins and consent",
  Интеграции: "Integrations",
  Сбросить: "Reset",
  Готово: "Done",
  Иерархия: "Hierarchy",
  Автосохранение: "Autosave",
  "Чувствительность камеры": "Orbit sensitivity",
  Графит: "Graphite",
  Север: "North",
  "Высокий контраст": "High contrast",
  "Разрешение 3D": "3D resolution",
  "Частота предпросмотра": "Preview rate",
  "Сглаживание новых проектов": "Default smoothing",
  "Уведомления об автокопии": "Autosave notifications",
  "Подпапка проектов": "Project folder",
  Папка: "Folder",
  Имя: "Name",
  Продолжить: "Continue",
  Назад: "Back",
  Отмена: "Cancel",
  Проект: "Project",
  "Сохранить как…": "Save as…",
  "Скачать копию JSON": "Download JSON copy",
  Переименовать: "Rename",
  "Закрыть проект": "Close project",
  Закрыть: "Close",
  "Переименовать проект": "Rename project",
  "Сохранить проект": "Save project",
  Применить: "Apply",
  Сброс: "Reset",
  Интенсивность: "Strength",
  Кривая: "Curve",
  Предпросмотр: "Preview",
  "Сглаживание переходов": "Transition smoothing",
  "Взять бластер": "Equip blaster",
  "Взять позу прицеливания": "Aim pose",
  "Включить плагин": "Enable plugin",
  АНИМАЦИЯ: "ANIMATION",
  "● ИЗМЕНЕНО": "● MODIFIED",
  "Найти настройку…": "Find a setting…",
  "Найти кость…": "Find bone…",
  "IK · 2 сустава (β)": "IK · 2 joints (β)",
  "Поворот Y, °": "Yaw, °",
  Масштаб: "Scale",
  "Импорт модели": "Import model",
  "К выбранной кости": "Attach to joint",
  "Отвязать объект": "Detach object",
  "Выкл.": "Off",
  "Отключить и отозвать согласие": "Disable and revoke",
  "Без ограничения": "Uncapped",
  "Экспериментальный IK": "Experimental IK",
};
const source = new WeakMap<Node, string>();
const reverse = Object.fromEntries(
  Object.entries(pairs).map(([a, b]) => [b, a]),
);
let locale = "",
  observer: MutationObserver | undefined;
export function language(lang: string) {
  if (locale === lang) return;
  locale = lang;
  document.documentElement.lang = lang;
  const dict = lang === "en" ? pairs : reverse;
  function visit(n: Node) {
    if (n.nodeType === 3) {
      const s = n.textContent?.trim().replace(/\s+/g, " ");
      if (s && Object.hasOwn(dict, s)) {
        if (lang === "en") {
          source.set(n, s);
          n.textContent = dict[s];
        } else n.textContent = source.get(n) ?? dict[s];
      }
    } else if (
      n instanceof Element &&
      !n.matches(
        "#tree,#recent small,#name,#projectName,pre,script,svg,#status,#time,#perf,#track,#markers",
      )
    ) {
      if (n instanceof HTMLElement && dict[n.title]) n.title = dict[n.title];
      if (n instanceof HTMLInputElement && dict[n.placeholder])
        n.placeholder = dict[n.placeholder];
      n.childNodes.forEach(visit);
    }
  }
  observer?.disconnect();
  visit(document.body);
  if (lang === "en") {
    observer = new MutationObserver((records) => {
      for (const r of records)
        if (
          !(r.target as Element).closest?.(
            "#tree,#name,#markers,#track,#status,#projectName",
          )
        )
          r.addedNodes.forEach(visit);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
}
