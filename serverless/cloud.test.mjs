import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { parse } from "../tgcloud/lib/request.js";
import { render, preview } from "../tgcloud/lib/render.js";
import schema from "../tgcloud/lib/contract.js";
import { api, kv, tasks } from "./sdk.mjs";

registerHooks({
  resolve(name, context, next) {
    if (name === "sdk")
      return {
        url: new URL("./sdk.mjs", import.meta.url).href,
        shortCircuit: true,
      };
    return next(name, context);
  },
});
const { default: message } = await import("../tgcloud/handlers/message.js");
const { default: task } = await import("../tgcloud/tasks/publish.js");
const json = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const example = json("../backend/tests/example.json");
const { style } = parse(JSON.stringify(example));

test("v1 schema, validation, normalization and byte limit", () => {
  assert.deepEqual(schema, json("../shared/schemas/request.json"));
  for (const change of [
    { action: "exec" },
    { version: 2 },
    { user_id: 2 },
    { text: "🤖" },
    { text: "a ".repeat(13) },
    { text: " " },
    { text: "x".repeat(33) },
    { style: { ...style, font: "../../bad" } },
    { style: { ...style, extra: 1 } },
    { animation: { ...example.animation, type: "pulse" } },
  ]) {
    assert.throws(() => parse(JSON.stringify({ ...example, ...change })));
  }
  const raw = JSON.stringify({ ...example, text: "Слово\nі\u0308жа!" });
  assert.deepEqual(parse(raw).words, ["Слово", "їжа!"]);
  assert.throws(() => parse(raw.padEnd(4096)));
});

function decode(file, w, h) {
  const b = Buffer.from(file);
  assert.equal(b.readUInt32BE(16), w);
  assert.equal(b.readUInt32BE(20), h);
  assert.equal(b[25], 6);
  const data = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33)));
  assert.equal(data.length, h * (w * 4 + 1));
  return data;
}
test("transparent 100px PNGs, both fonts, plus multi-row preview", () => {
  for (const word of ["A", "Ёж", "Привіт", "W".repeat(32), "!"])
    for (const font of ["rubik", "default-bold"]) {
      const rows = decode(
        render(word, { ...style, font, gradient: true, glow: true }),
        100,
        100,
      );
      let visible = false;
      for (let y = 0; y < 100; y++)
        for (let x = 0; x < 100; x++) {
          const a = rows[y * 401 + 4 * x + 4];
          if (x === 0 || x === 99 || y === 0 || y === 99) assert.equal(a, 0);
          if (a > 80) visible = true;
        }
      assert.ok(visible);
    }
  decode(preview(["a", "b", "c", "d", "e"], style), 480, 240);
});

test("localized private keyboard, rate limit, lost response, repeat, preview and rollover", async () => {
  const user = {
    from: { id: 42, language_code: "uk-UA" },
    chat: { id: 42, type: "private" },
  };
  const data = {
    ...user,
    web_app_data: { data: JSON.stringify({ ...example, text: "Так Hi Так" }) },
  };
  const sent = [],
    queue = [],
    packs = new Map(),
    storage = new Map();
  let uploads = 0,
    photos = 0,
    limit = true,
    lost = true;
  Object.assign(kv, {
    get: (k) => storage.get(k),
    getMany: (keys) => keys.map((k) => storage.get(k)),
    set: (k, v) => storage.set(k, v),
    delete: (k) => storage.delete(k),
    add(k, v) {
      if (storage.has(k)) return false;
      storage.set(k, v);
      return true;
    },
    compareAndSwap(k, v, next) {
      if (storage.get(k) !== v) return { ok: false };
      storage.set(k, next);
      return { ok: true };
    },
  });
  tasks.enqueue = (name, job, options) => {
    assert.equal(name, "publish");
    queue.push({ job, options });
    queue.sort((a, b) => (a.options?.delay ?? 0) - (b.options?.delay ?? 0));
  };
  const sticker = (id) => ({
    file_id: id,
    file_unique_id: "converted" + id,
    custom_emoji_id: "id" + id,
  });
  Object.assign(api, {
    getMe: () => ({ id: 42, username: "DemoBot" }),
    sendMessage(m) {
      sent.push(m);
      return { message_id: 123 };
    },
    editMessageText(m) {
      sent.push(m);
    },
    sendPhoto(m) {
      const { photo } = m;
      if (typeof photo === "string") {
        sent.push(m);
        return;
      }
      photos++;
      decode(photo.bytes, 360, 120);
    },
    getStickerSet: ({ name }) => packs.get(name),
    uploadStickerFile({ user_id, sticker_format }) {
      assert.equal(user_id, 42);
      assert.equal(sticker_format, "static");
      if (limit) {
        limit = false;
        throw { code: 429, parameters: { retry_after: 7 } };
      }
      return { file_id: String(++uploads), file_unique_id: "upload" + uploads };
    },
    createNewStickerSet({ name, stickers, sticker_type }) {
      assert.ok(name.endsWith("_by_DemoBot"));
      assert.equal(sticker_type, "custom_emoji");
      packs.set(name, { stickers: [sticker(stickers[0].sticker)] });
    },
    addStickerToSet({ name, sticker: item }) {
      packs.get(name).stickers.push(sticker(item.sticker));
      if (lost) {
        lost = false;
        throw Error("offline");
      }
    },
  });
  await message({ ...user, text: "/start" });
  assert.equal(sent[0].photo, "https://app42.tgcloud.ai/welcome.jpg");
  assert.match(sent[0].caption, /Введіть фразу/);
  const sendPhoto = api.sendPhoto;
  api.sendPhoto = () => { throw { code: 400 }; };
  await message({ ...user, text: "/start" });
  api.sendPhoto = sendPhoto;
  assert.equal(sent[1].text, sent[0].caption);
  assert.deepEqual(sent[1].reply_markup, sent[0].reply_markup);
  assert.equal(
    sent[0].reply_markup.keyboard[0][0].web_app.url,
    "https://app42.tgcloud.ai/?launch=keyboard&lang=uk",
  );
  await message(data);
  await message(data);
  assert.equal(queue.length, 1);
  await task(queue.shift().job);
  assert.equal(queue[0].options.delay, 7);
  async function drain() {
    for (let i = 0; queue.length && i < 60; i++) await task(queue.shift().job);
    assert.equal(queue.length, 0);
  }
  await drain();
  assert.ok(sent.some((m) => m.text?.includes("1/3")));
  assert.ok(sent.some((m) => m.text?.includes("2/3")));
  assert.ok(
    sent.some(
      (m) => m.text?.includes("3/3") && m.text.includes("t.me/addemoji/"),
    ),
  );
  assert.equal(photos, 1);
  assert.equal(uploads, 2);
  assert.deepEqual(
    sent.at(-1).entities.map((e) => e.custom_emoji_id),
    ["id1", "id2", "id1"],
  );
  await message(data);
  await drain();
  assert.equal(uploads, 2);
  packs
    .values()
    .next()
    .value.stickers.push(...Array(198).fill(sticker("x")));
  await message({ ...user, web_app_data: { data: JSON.stringify(example) } });
  await drain();
  assert.equal(packs.size, 2);

  // Simulate a worker killed after Telegram added a sticker. Drop its
  // immediate continuation and leave only work scheduled before the write.
  const before = uploads;
  const add = api.addStickerToSet;
  let backup;
  api.addStickerToSet = (args) => {
    add(args);
    backup = queue.filter((q) => q.options?.delay >= 20);
  };
  await message({
    ...user,
    web_app_data: { data: JSON.stringify({ ...example, text: "New Hi Так" }) },
  });
  await task(queue.shift().job);
  assert.ok(backup.length);
  queue.splice(0, queue.length, ...backup);
  await drain();
  assert.equal(uploads, before + 1);
  assert.equal(storage.has("job:42"), false);
  assert.equal(photos, 4);
});
