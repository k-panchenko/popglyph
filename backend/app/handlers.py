import asyncio
import logging
import tempfile
from pathlib import Path

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandStart
from aiogram.types import (
    FSInputFile,
    KeyboardButton,
    Message,
    MessageEntity,
    ReplyKeyboardMarkup,
    WebAppInfo,
)

from .config import Settings
from .i18n import MESSAGES, Messages, language
from .protocol import parse
from .publishing import Publisher, Result, retry
from .rendering import preview


async def deliver(message: Message, items: list[Result], copy: Messages) -> None:
    links = "\n".join(dict.fromkeys(f"https://t.me/addemoji/{i.pack}" for i in items))
    await retry(lambda: message.answer(links))
    entities = [
        MessageEntity(type="custom_emoji", offset=n, length=1, custom_emoji_id=i.emoji)
        for n, i in enumerate(items)
    ]
    try:
        sent = await retry(lambda: message.answer("✨" * len(items), entities=entities))
        if [e.custom_emoji_id for e in sent.entities or [] if e.type == "custom_emoji"] == [
            i.emoji for i in items
        ]:
            return
    except TelegramBadRequest:
        logging.getLogger(__name__).info("custom_emoji_unavailable")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "preview.png"
        await asyncio.to_thread(preview, [i.picture for i in items], path)
        await retry(lambda: message.answer_photo(FSInputFile(path), caption=copy.preview))


def router(settings: Settings, publisher: Publisher) -> Router:
    routes = Router()
    routes.message.filter(F.chat.type == "private", F.from_user)
    active = set()
    slots = asyncio.Semaphore(settings.max_concurrent_jobs)

    @routes.message(CommandStart())
    async def start(message: Message) -> None:
        lang = language(message.from_user.language_code)
        copy = MESSAGES[lang]
        if not settings.allows(message.from_user.id):
            await message.answer(copy.denied)
            return
        button = KeyboardButton(
            text=copy.create,
            web_app=WebAppInfo(
                url=str(settings.mini_app_url)
                + ("&" if settings.mini_app_url.query else "?")
                + f"launch=keyboard&lang={lang}"
            ),
        )
        await message.answer(
            copy.welcome,
            reply_markup=ReplyKeyboardMarkup(keyboard=[[button]], resize_keyboard=True),
        )

    @routes.message(F.web_app_data)
    async def submit(message: Message) -> None:
        uid = message.from_user.id
        lang = language(message.from_user.language_code)
        copy = MESSAGES[lang]
        if not settings.allows(uid):
            await message.answer(copy.denied)
            return
        try:
            req = parse(message.web_app_data.data)
        except (ValueError, RecursionError):
            await message.answer(copy.invalid)
            return
        if uid in active or slots.locked():
            await message.answer(copy.busy)
            return
        async with slots:
            active.add(uid)
            try:
                status = await retry(
                    lambda: message.answer(f"{copy.creating} · 0/{len(req.words)}")
                )
                items = []
                known = {}
                last = asyncio.get_running_loop().time()
                async with asyncio.timeout(300):
                    for word in req.words:
                        if word not in known:
                            known[word] = await publisher.publish(
                                uid, req.model_copy(update={"text": word})
                            )
                        items.append(known[word])
                        now = asyncio.get_running_loop().time()
                        if now - last >= 2 and len(items) < len(req.words):
                            await retry(
                                lambda: status.edit_text(
                                    f"{copy.published} · {len(items)}/{len(req.words)}"
                                )
                            )
                            last = now
                    await retry(
                        lambda: status.edit_text(f"{copy.done} · {len(items)}/{len(items)}")
                    )
                    await deliver(message, items, copy)
            except Exception as exc:  # noqa: BLE001 - sanitize errors at the application boundary
                logging.getLogger(__name__).error("job_failed %s", type(exc).__name__)
                await retry(lambda: message.answer(copy.failed))
            finally:
                active.remove(uid)

    return routes
