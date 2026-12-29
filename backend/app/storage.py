from pathlib import Path

import aiosqlite


async def connect(path: Path) -> aiosqlite.Connection:
    db = await aiosqlite.connect(path, isolation_level=None)
    db.row_factory = aiosqlite.Row
    await db.executescript("""
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS packs (
        name TEXT PRIMARY KEY, bot INTEGER, user INTEGER, format TEXT, status TEXT);
    CREATE TABLE IF NOT EXISTS items (
        bot INTEGER, user INTEGER, hash TEXT, config TEXT, pack TEXT, status TEXT,
        file_id TEXT, unique_id TEXT, emoji_id TEXT, previous TEXT,
        PRIMARY KEY(bot,user,hash));
    CREATE TABLE IF NOT EXISTS attempts (
        id INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP,
        bot INTEGER, user INTEGER, hash TEXT, status TEXT, error TEXT);
    """)
    return db
