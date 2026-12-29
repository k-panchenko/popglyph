import asyncio
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import pytest
from aiogram import Bot, Dispatcher
from aiogram.exceptions import TelegramBadRequest, TelegramRetryAfter
from aiogram.types import Chat, Message, Update, User, WebAppData

from app.config import Settings
from app.handlers import deliver, router
from app.i18n import MESSAGES
from app.publishing import Publisher, Result, retry
from app.storage import connect


def test_publish(tmp_path, payload):
    async def scenario():
        bot = AsyncMock()
        bot.id = 111
        sets = {}
        uploads = []

        async def upload(**kw):
            number = str(len(uploads))
            uploads.append(kw["sticker_format"])
            return NS(file_id=number, file_unique_id=number)

        async def get(name):
            if name not in sets:
                raise TelegramBadRequest(method=None, message="STICKERSET_INVALID")
            return sets[name]

        def emoji(file):
            return NS(file_id=file, file_unique_id=file, custom_emoji_id="e" + file)

        async def create(name, stickers, sticker_type, **kw):
            assert name.endswith("_by_DemoBot") and sticker_type == "custom_emoji"
            sets[name] = NS(name=name, stickers=[emoji(stickers[0].sticker)])

        async def add(name, sticker, **kw):
            sets[name].stickers.append(emoji(sticker.sticker))
            raise TimeoutError

        bot.upload_sticker_file.side_effect = upload
        bot.create_new_sticker_set.side_effect = create
        bot.get_sticker_set.side_effect = get
        bot.add_sticker_to_set.side_effect = add
        db = await connect(tmp_path / "data.db")
        try:
            pub = Publisher(bot, "DemoBot", db, tmp_path)
            payload.text = "Вот"
            first = await pub.publish(5, payload)
            assert first.emoji == "e0"
            await db.close()
            db = await connect(tmp_path / "data.db")
            pub = Publisher(bot, "DemoBot", db, tmp_path)
            assert first == await pub.publish(5, payload)
            payload.text = "это"
            with pytest.raises(TimeoutError):
                await pub.publish(5, payload)
            assert (await pub.publish(5, payload)).emoji == "e1"
            assert bot.add_sticker_to_set.await_count == 1
            sets[first.pack].stickers.extend([emoji("x")] * 198)
            payload.text = "да!"
            assert (await pub.publish(5, payload)).pack != first.pack
            payload.animation.type = "pulse"
            video = await pub.publish(5, payload)
            assert video.pack != first.pack and uploads == ["static"] * 3 + ["video"]
            assert (
                len(await db.execute_fetchall("select * from attempts where status='failed'")) == 1
            )
            del sets[video.pack]
            assert (await pub.publish(5, payload)).pack != video.pack
        finally:
            await db.close()

    asyncio.run(scenario())


def test_retry():
    call = AsyncMock(
        side_effect=[TelegramRetryAfter(method=None, message="wait", retry_after=0), True]
    )
    assert asyncio.run(retry(call)) and call.await_count == 2


def test_updates(payload, tmp_path):
    async def scenario():
        cfg = Settings(
            _env_file=None,
            bot_token="111:test",
            mini_app_url="https://example.org/",
            allowed_user_ids="42, 43",
        )
        pub = AsyncMock()
        pub.publish.side_effect = [Result("pack", "1", tmp_path), Result("pack", "2", tmp_path)]
        dp = Dispatcher()
        dp.include_router(router(cfg, pub))
        async with Bot("111:test") as bot:
            calls = []

            async def session(bot, method, **kwargs):
                calls.append(method)
                return Message(
                    message_id=7,
                    date=0,
                    chat=Chat(id=42, type="private"),
                    entities=getattr(method, "entities", None),
                ).as_(bot)

            bot.session.make_request = session

            async def send(user, raw=None, lang=None):
                values = {
                    "message_id": 1,
                    "date": 0,
                    "chat": Chat(id=user, type="private"),
                    "from_user": User(id=user, is_bot=False, first_name="A", language_code=lang),
                }
                msg = (
                    Message(**values, web_app_data=WebAppData(button_text="key", data=raw))
                    if raw
                    else Message(**values, text="/start")
                )
                await dp.feed_update(bot, Update(update_id=1, message=msg))

            for lang, label, code in [
                ("ru-RU", "Создать эмодзи", "ru"),
                ("uk-UA", "Створити емодзі", "uk"),
                ("es", "Create emoji", "en"),
            ]:
                await send(42, lang=lang)
                button = calls[-1].reply_markup.keyboard[0][0]
                assert button.text == label and f"lang={code}" in button.web_app.url
            await send(42)
            assert "launch=keyboard" in calls[-1].reply_markup.keyboard[0][0].web_app.url
            await send(45, payload.model_dump_json())
            assert "denied" in calls[-1].text
            await send(42, '{"user_id":42}')
            assert "Invalid" in calls[-1].text
            payload.text = "да нет да"
            await send(42, payload.model_dump_json())
            assert [c.args[0] for c in pub.publish.await_args_list] == [42, 42]
            assert [e.custom_emoji_id for e in calls[-1].entities] == ["1", "2", "1"]
            assert calls[-2].text == "https://t.me/addemoji/pack"

    asyncio.run(scenario())


def test_fallback():
    msg = AsyncMock()
    msg.answer.side_effect = [None, NS(entities=[])]
    from pathlib import Path

    asyncio.run(
        deliver(
            msg, [Result("pack", "1", Path(__file__).parent / "golden/Вот.png")], MESSAGES["uk"]
        )
    )
    msg.answer_photo.assert_awaited_once()
    assert msg.answer_photo.await_args.kwargs["caption"] == MESSAGES["uk"].preview


def test_long_polling_and_shutdown(monkeypatch, tmp_path):
    from aiogram.client.session.aiohttp import AiohttpSession
    from aiogram.methods import GetMe, GetUpdates

    from app import __main__ as entry

    async def scenario():
        started = asyncio.Event()

        async def fake(self, bot, method, **kwargs):
            if isinstance(method, GetMe):
                return User(id=111, is_bot=True, first_name="Demo", username="DemoBot")
            assert isinstance(method, GetUpdates)
            assert method.timeout > 0
            started.set()
            await asyncio.Event().wait()

        monkeypatch.setattr(AiohttpSession, "make_request", fake)
        monkeypatch.setattr(
            entry,
            "Settings",
            lambda: Settings(
                _env_file=None,
                bot_token="111:test",
                mini_app_url="https://example.org",
                data_dir=tmp_path,
            ),
        )
        dp = Dispatcher()
        monkeypatch.setattr(entry, "Dispatcher", lambda: dp)
        task = asyncio.create_task(entry.main())
        await asyncio.wait_for(started.wait(), 5)
        await dp.stop_polling()
        await asyncio.wait_for(task, 5)
        assert (tmp_path / "factory.db").is_file()

    asyncio.run(scenario())
