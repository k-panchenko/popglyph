import { render } from "./render.js";

// Pack names are generated below with a hex prefix and Telegram's bot suffix.
export function packOwner(name) {
  return name.slice(name.indexOf("_by_") + 4);
}

function packTitle(name) {
  return "PopGlyph · @" + packOwner(name);
}

async function pack(api, name) {
  try {
    const set = await api.getStickerSet({ name });
    if (set.title === "PopGlyph") {
      try {
        await api.setStickerSetTitle({ name, title: packTitle(name) });
      } catch (error) {
        if (error.code === 429) throw error;
        console.warn("pack title update failed", error.code ?? error.name);
      }
    }
    return set;
  } catch (error) {
    if (
      error.code === 400 &&
      /stickerset_invalid|sticker set not found/i.test(error.description)
    )
      return null;
    throw error;
  }
}

export async function publish({ api, kv, InputFile }, uid, word, style) {
  const bytes = render(word, style);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
  const key = "emoji:" + uid + ":" + hash;
  const active = "pack:" + uid;
  const [cached, currentPack] = await kv.getMany([key, active], {
    consistent: true,
  });
  let current = currentPack;
  let set = null;
  if (cached) {
    set = await pack(api, cached.name);
    if (set) {
      const item = await match(kv, key, cached, set);
      if (item) return item;
    }
  }
  if (current && current !== cached?.name) set = await pack(api, current);
  if (!current || !set || set.stickers.length >= 200) {
    const me = await api.getMe();
    current =
      "pg" +
      crypto.randomUUID().replaceAll("-", "").slice(0, 20) +
      "_by_" +
      me.username;
    set = null;
  }
  const file = await api.uploadStickerFile({
    user_id: uid,
    sticker_format: "static",
    sticker: new InputFile(bytes, "emoji.png", { type: "image/png" }),
  });
  const sticker = {
    format: "static",
    sticker: file.file_id,
    emoji_list: ["✨"],
  };
  const pending = {
    name: current,
    before: set?.stickers.map((s) => s.file_unique_id) ?? [],
    unique: file.file_unique_id,
    file: file.file_id,
  };
  await kv.set("pending:" + uid, hash);
  await kv.set(key, pending);
  await kv.set(active, current);
  if (set) await api.addStickerToSet({ user_id: uid, name: current, sticker });
  else
    await api.createNewStickerSet({
      user_id: uid,
      name: current,
      title: packTitle(current),
      sticker_type: "custom_emoji",
      stickers: [sticker],
    });
  // Check Telegram in a separate invocation, after its conversion has settled.
  return { pendingKey: key };
}

async function match(kv, key, cached, set) {
  let found = set.stickers.find(
    (s) =>
      s.custom_emoji_id === cached.id || s.file_unique_id === cached.unique,
  );
  if (!found && cached.before) {
    const [, uid, hash] = key.split(":");
    if ((await kv.get("pending:" + uid, { consistent: true })) === hash) {
      const additions = set.stickers.filter(
        (s) => !cached.before.includes(s.file_unique_id),
      );
      if (additions.length === 1) found = additions[0];
    }
  }
  if (!found?.custom_emoji_id) return null;
  const item = { name: cached.name, id: found.custom_emoji_id };
  if (!cached.id)
    await kv.set(key, {
      ...item,
      unique: found.file_unique_id,
      file: found.file_id,
    });
  return item;
}

export async function confirm({ api, kv }, key) {
  const cached = await kv.get(key, { consistent: true });
  const set = cached && (await pack(api, cached.name));
  const item = set && (await match(kv, key, cached, set));
  if (!item) throw Error("unconfirmed");
  return item;
}
