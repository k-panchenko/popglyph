import asyncio
import json
import logging
import shutil

from aiogram import Bot, Dispatcher

from .config import Settings
from .handlers import router
from .publishing import Publisher, retry
from .storage import connect


class Log(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return json.dumps(
            {
                "level": record.levelname,
                "source": record.name,
                "event": record.getMessage().replace(self.token, "[private]"),
            }
        )

    def __init__(self, token: str):
        super().__init__()
        self.token = token


async def main() -> None:
    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            logging.getLogger(__name__).error("missing binary %s", tool)
            raise FileNotFoundError(tool)
    settings = Settings()
    token = settings.bot_token.get_secret_value()
    handler = logging.StreamHandler()
    handler.setFormatter(Log(token))
    logging.basicConfig(level=settings.log_level, handlers=[handler])
    settings.data_dir.mkdir(exist_ok=True, parents=True)
    async with Bot(token) as bot:
        me = await retry(bot.get_me)
        db = await connect(settings.data_dir / "factory.db")
        try:
            publisher = Publisher(bot, me.username, db, settings.data_dir)
            dispatcher = Dispatcher()
            dispatcher.include_router(router(settings, publisher))
            await dispatcher.start_polling(
                bot,
                close_bot_session=False,
                tasks_concurrency_limit=settings.max_concurrent_jobs + 8,
                tasks_shutdown_timeout=30,
            )
        finally:
            await db.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as exc:  # noqa: BLE001 - sanitize errors at the application boundary
        logging.getLogger(__name__).critical("startup_failed %s", type(exc).__name__)
        raise SystemExit(1) from None
