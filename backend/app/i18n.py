from dataclasses import dataclass


@dataclass(frozen=True)
class Messages:
    create: str
    welcome: str
    denied: str
    invalid: str
    busy: str
    creating: str
    published: str
    done: str
    preview: str
    failed: str


MESSAGES = {
    "en": Messages(
        create="Create emoji",
        welcome="Open the editor and enter a phrase. Each word becomes a separate emoji.",
        denied="Access denied.",
        invalid="Invalid settings. Please reopen the editor.",
        busy="The bot is busy creating emoji. Please try again shortly.",
        creating="Creating emoji",
        published="Published",
        done="Done",
        preview="Your emoji in phrase order",
        failed="Couldn't finish your request. Try again to reuse any emoji already published.",
    ),
    "ru": Messages(
        create="Создать эмодзи",
        welcome="Введите фразу в редакторе. Каждое слово станет отдельным эмодзи.",
        denied="Доступ закрыт.",
        invalid="Неверные настройки. Откройте редактор заново.",
        busy="Бот создаёт эмодзи. Попробуйте чуть позже.",
        creating="Создаю эмодзи",
        published="Опубликовано",
        done="Готово",
        preview="Эмодзи в порядке слов во фразе",
        failed="Не удалось завершить запрос. Повторите его, уже опубликованные эмодзи сохранятся.",
    ),
    "uk": Messages(
        create="Створити емодзі",
        welcome="Введіть фразу в редакторі. Кожне слово стане окремим емодзі.",
        denied="Доступ заборонено.",
        invalid="Хибні налаштування. Відкрийте редактор знову.",
        busy="Бот створює емодзі. Спробуйте трохи пізніше.",
        creating="Створюю емодзі",
        published="Опубліковано",
        done="Готово",
        preview="Емодзі в порядку слів у фразі",
        failed="Не вдалося завершити запит. Повторіть його, уже опубліковані емодзі збережуться.",
    ),
}


def language(code: str | None) -> str:
    base = (code or "en").lower().split("-")[0]
    return base if base in MESSAGES else "en"
