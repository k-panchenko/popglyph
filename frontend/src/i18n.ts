export const locales = ["en", "ru", "uk"] as const;
export type Locale = (typeof locales)[number];
const messages = {
  Language: {
    ru: "Язык",
    uk: "Мова",
  },
  "You got this!": {
    ru: "Всё по силам!",
    uk: "Ти все зможеш!",
  },
  Preview: {
    ru: "Просмотр",
    uk: "Перегляд",
  },
  "Switch theme": {
    ru: "Сменить тему",
    uk: "Змінити тему",
  },
  "Your phrase": {
    ru: "Ваша фраза",
    uk: "Ваша фраза",
  },
  "Enter a phrase…": {
    ru: "Введите фразу…",
    uk: "Введіть фразу…",
  },
  Clear: {
    ru: "Очистить",
    uk: "Очистити",
  },
  emoji: {
    ru: "эмодзи",
    uk: "емодзі",
  },
  Resume: {
    ru: "Продолжить",
    uk: "Продовжити",
  },
  Pause: {
    ru: "Пауза",
    uk: "Пауза",
  },
  "Toggle zoom": {
    ru: "Изменить масштаб",
    uk: "Змінити масштаб",
  },
  "Your emoji will appear here": {
    ru: "Здесь появятся эмодзи",
    uk: "Тут з’являться емодзі",
  },
  "In chat": {
    ru: "В чате",
    uk: "У чаті",
  },
  Design: {
    ru: "Оформление",
    uk: "Оформлення",
  },
  Reset: {
    ru: "Сбросить",
    uk: "Скинути",
  },
  "Create emoji": {
    ru: "Создать эмодзи",
    uk: "Створити емодзі",
  },
  "To publish, tap “Create emoji” on the keyboard in your chat with the bot.": {
    ru: "Для публикации нажмите «Создать эмодзи» на клавиатуре в чате с ботом.",
    uk: "Щоб опублікувати, натисніть «Створити емодзі» на клавіатурі в чаті з ботом.",
  },
  "Telegram couldn't send your request. Reopen the editor with /start.": {
    ru: "Не удалось отправить запрос. Откройте редактор через /start.",
    uk: "Не вдалося надіслати запит. Відкрийте редактор через /start.",
  },
  Styles: {
    ru: "Стили",
    uk: "Стилі",
  },
  Text: {
    ru: "Текст",
    uk: "Текст",
  },
  Animation: {
    ru: "Анимация",
    uk: "Анімація",
  },
  "Text color": {
    ru: "Цвет текста",
    uk: "Колір тексту",
  },
  "Custom color": {
    ru: "Свой цвет",
    uk: "Власний колір",
  },
  Presets: {
    ru: "Пресеты",
    uk: "Шаблони",
  },
  Font: {
    ru: "Шрифт",
    uk: "Шрифт",
  },
  Uppercase: {
    ru: "Заглавные буквы",
    uk: "Великі літери",
  },
  Gradient: {
    ru: "Градиент",
    uk: "Градієнт",
  },
  Glow: {
    ru: "Свечение",
    uk: "Сяйво",
  },
  Shadow: {
    ru: "Тень",
    uk: "Тінь",
  },
  "End color": {
    ru: "Второй цвет",
    uk: "Другий колір",
  },
  Outline: {
    ru: "Обводка",
    uk: "Контур",
  },
  "Outline and shadow color": {
    ru: "Цвет контура и тени",
    uk: "Колір контуру й тіні",
  },
  Padding: {
    ru: "Отступ",
    uk: "Відступ",
  },
  "Vertical alignment": {
    ru: "По вертикали",
    uk: "По вертикалі",
  },
  "Horizontal alignment": {
    ru: "По горизонтали",
    uk: "По горизонталі",
  },
  Top: {
    ru: "Сверху",
    uk: "Зверху",
  },
  Bottom: {
    ru: "Снизу",
    uk: "Знизу",
  },
  Left: {
    ru: "Слева",
    uk: "Ліворуч",
  },
  Right: {
    ru: "Справа",
    uk: "Праворуч",
  },
  Center: {
    ru: "По центру",
    uk: "По центру",
  },
  "Text scales to fit each emoji.": {
    ru: "Размер шрифта подбирается автоматически.",
    uk: "Розмір шрифту добирається автоматично.",
  },
  "Duration (s)": {
    ru: "Цикл, сек",
    uk: "Цикл, с",
  },
  "Intensity (%)": {
    ru: "Сила, %",
    uk: "Сила, %",
  },
  None: {
    ru: "Без анимации",
    uk: "Без анімації",
  },
  Pulse: {
    ru: "Пульс",
    uk: "Пульс",
  },
  Shake: {
    ru: "Дрожание",
    uk: "Тремтіння",
  },
  Bounce: {
    ru: "Прыжок",
    uk: "Стрибок",
  },
  Rainbow: {
    ru: "Радуга",
    uk: "Веселка",
  },
  Fade: {
    ru: "Затухание",
    uk: "Згасання",
  },
  "Pop art": {
    ru: "Поп-арт",
    uk: "Попарт",
  },
  Comic: {
    ru: "Комикс",
    uk: "Комікс",
  },
  Neon: {
    ru: "Неон",
    uk: "Неон",
  },
  Candy: {
    ru: "Зефир",
    uk: "Зефір",
  },
  Fire: {
    ru: "Огонь",
    uk: "Вогонь",
  },
  Mono: {
    ru: "Моно",
    uk: "Моно",
  },
  "Requests cannot exceed 4096 bytes.": {
    ru: "Размер запроса больше 4096 байт.",
    uk: "Розмір запиту перевищує 4096 байтів.",
  },
  "Enter a phrase.": {
    ru: "Введите фразу.",
    uk: "Введіть фразу.",
  },
  "Use up to 240 characters.": {
    ru: "Максимум 240 символов.",
    uk: "Щонайбільше 240 символів.",
  },
  "Use up to 12 words.": {
    ru: "Максимум 12 слов.",
    uk: "Щонайбільше 12 слів.",
  },
  "Use up to 32 characters per word.": {
    ru: "Максимум 32 символа в слове.",
    uk: "До 32 символів у слові.",
  },
  "Check your style and animation settings.": {
    ru: "Проверьте настройки стиля и анимации.",
    uk: "Перевірте налаштування стилю й анімації.",
  },
  "This font doesn't support “{char}”.": {
    ru: "Шрифт не поддерживает символ «{char}».",
    uk: "Шрифт не підтримує символ «{char}».",
  },
};
export type Label = keyof typeof messages;
export function translator(locale: Locale) {
  return (label: Label): string =>
    locale === "en" ? label : messages[label][locale];
}
export function preferredLocale(): Locale {
  let saved = null;
  try {
    saved = localStorage.getItem("popglyph-language");
  } catch {
    /* Optional storage */
  }
  const code = (
    saved ||
    new URLSearchParams(location.search).get("lang") ||
    navigator.language
  )
    .toLowerCase()
    .split("-")[0];
  return locales.find((l) => l === code) ?? "en";
}
