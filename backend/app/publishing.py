import asyncio
import hashlib
import json
import secrets
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path

import aiosqlite
from aiogram import Bot
from aiogram.exceptions import (
    TelegramBadRequest,
    TelegramNetworkError,
    TelegramRetryAfter,
    TelegramServerError,
)
from aiogram.types import FSInputFile, InputSticker, Sticker, StickerSet

from .protocol import Request
from .worker import generate


async def retry[T](call: Callable[[], Awaitable[T]]) -> T:
    for delay in (1, 2, 4):
        try:
            return await call()
        except TelegramRetryAfter as e:
            await asyncio.sleep(e.retry_after)
        except (TelegramNetworkError, TelegramServerError):
            await asyncio.sleep(delay)
    return await call()


@dataclass(frozen=True)
class Result:
    pack: str
    emoji: str
    picture: Path


class Publisher:
    def __init__(self, bot: Bot, username: str, db: aiosqlite.Connection, directory: Path):
        self.bot = bot
        self.username = username
        self.db = db
        self.directory = directory

    async def lookup(self, name: str) -> StickerSet | None:
        try:
            return await retry(lambda: self.bot.get_sticker_set(name=name))
        except TelegramBadRequest as exc:
            if (
                "stickerset_invalid" in exc.message.lower()
                or "sticker set not found" in exc.message.lower()
            ):
                return None
            raise

    async def publish(self, uid: int, req: Request) -> Result:
        config = req.model_dump_json()
        # Ignore controls that do not affect the rendered resource.
        canonical = req.model_dump()
        if req.style.uppercase:
            canonical["text"] = req.text.upper()
        if not req.style.gradient:
            canonical["style"].pop("endColor")
        if req.animation.type == "none":
            canonical["animation"] = {"type": "none"}

        key = hashlib.sha256(json.dumps(canonical, sort_keys=True).encode()).hexdigest()
        ids = (self.bot.id, uid, key)
        cursor = await self.db.execute(
            "INSERT INTO attempts(bot,user,hash,status) VALUES(?,?,?,'started')", ids
        )
        try:
            result = await self._publish(ids, config, req)
        except (Exception, asyncio.CancelledError) as exc:
            await self.db.execute(
                "UPDATE attempts SET status='failed',error=? WHERE id=?",
                (type(exc).__name__, cursor.lastrowid),
            )
            raise
        await self.db.execute("UPDATE attempts SET status='done' WHERE id=?", (cursor.lastrowid,))
        return result

    async def _publish(self, ids: tuple[int, int, str], config: str, req: Request) -> Result:
        bot, uid, key = ids
        fmt = "static" if req.animation.type == "none" else "video"
        path = (
            self.directory / str(bot) / str(uid) / (key + (".png" if fmt == "static" else ".webm"))
        )
        picture = path.with_suffix(".png")
        rows = await self.db.execute_fetchall(
            "SELECT * FROM items WHERE bot=? AND user=? AND hash=?", ids
        )
        old = rows[0] if rows else None
        if not picture.exists() or not path.exists() or not old:
            await generate(req, path)
        if old:
            pack = await self.lookup(old["pack"])
            if pack:
                sticker = match(
                    pack,
                    old["unique_id"],
                    old["emoji_id"],
                    json.loads(old["previous"]) if old["status"] == "pending" else None,
                )
                if sticker:
                    return await self.save(ids, pack.name, sticker, picture)
        for _ in range(3):
            packs = await self.db.execute_fetchall(
                "SELECT * FROM packs WHERE bot=? AND user=? AND format=? AND status IN ('new','open') ORDER BY rowid DESC LIMIT 1",
                (bot, uid, fmt),
            )
            if packs:
                name = packs[0]["name"]
                pack = await self.lookup(name)
                if (not pack and packs[0]["status"] == "open") or (
                    pack and len(pack.stickers) >= 200
                ):
                    await self.db.execute("UPDATE packs SET status='closed' WHERE name=?", (name,))
                    continue
            else:
                name = f"te{secrets.token_hex(10)}_by_{self.username}"
                await self.db.execute(
                    "INSERT INTO packs VALUES(?,?,?,?,'new')", (name, bot, uid, fmt)
                )
                pack = None
            # A later upload makes an earlier snapshot ambiguous on recovery.
            await self.db.execute(
                "UPDATE items SET previous='null' WHERE pack=? AND status='pending' AND hash<>?",
                (name, key),
            )
            file = await retry(
                lambda: self.bot.upload_sticker_file(
                    user_id=uid, sticker=FSInputFile(path), sticker_format=fmt
                )
            )
            previous = [s.file_unique_id for s in pack.stickers] if pack else []
            await self.db.execute(
                "INSERT OR REPLACE INTO items VALUES(?,?,?,?,?,'pending',?,?,NULL,?)",
                (*ids, config, name, file.file_id, file.file_unique_id, json.dumps(previous)),
            )
            item = InputSticker(sticker=file.file_id, format=fmt, emoji_list=["✨"])
            try:
                if pack:
                    await retry(
                        lambda name=name, item=item: self.bot.add_sticker_to_set(
                            user_id=uid, name=name, sticker=item
                        )
                    )
                else:
                    await retry(
                        lambda name=name, item=item: self.bot.create_new_sticker_set(
                            user_id=uid,
                            name=name,
                            title="PopGlyph",
                            sticker_type="custom_emoji",
                            stickers=[item],
                        )
                    )
            except TelegramBadRequest as e:
                reason = e.message.lower()
                if "stickers_too_much" in reason or "too many stickers" in reason:
                    await self.db.execute("UPDATE packs SET status='closed' WHERE name=?", (name,))
                    continue
                if "name is already occupied" not in reason and "name_occupied" not in reason:
                    raise
            for pause in (0, 0.5, 1.5):
                await asyncio.sleep(pause)
                updated = await self.lookup(name)
                if updated:
                    sticker = match(updated, file.file_unique_id, None, previous)
                    if sticker:
                        return await self.save(ids, name, sticker, picture)
            raise RuntimeError("unconfirmed sticker")
        raise RuntimeError("pack unavailable")

    async def save(
        self, ids: tuple[int, int, str], name: str, sticker: Sticker, picture: Path
    ) -> Result:
        if not sticker.custom_emoji_id:
            raise ValueError("missing emoji ID")
        await self.db.execute(
            "UPDATE items SET status='published',file_id=?,unique_id=?,emoji_id=?,previous='[]' WHERE bot=? AND user=? AND hash=?",
            (sticker.file_id, sticker.file_unique_id, sticker.custom_emoji_id, *ids),
        )
        await self.db.execute(
            "UPDATE packs SET status='open' WHERE name=? AND status='new'", (name,)
        )
        return Result(name, sticker.custom_emoji_id, picture)


def match(
    pack: StickerSet, unique: str, emoji: str | None, previous: list[str] | None
) -> Sticker | None:
    for s in pack.stickers:
        if s.file_unique_id == unique or (emoji and s.custom_emoji_id == emoji):
            return s
    # Telegram may convert uploads. Accept only one unambiguous addition.
    if previous is not None:
        added = [s for s in pack.stickers if s.file_unique_id not in previous]
        if len(added) == 1:
            return added[0]
    return None
