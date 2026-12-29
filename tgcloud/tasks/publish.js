import { api, kv, tasks, InputFile } from "sdk";
import messages from "../lib/messages.js";
import { publish, confirm, packOwner } from "../lib/publish.js";
import { progress } from "../lib/progress.js";
import { preview } from "../lib/render.js";

async function deliver(job, copy) {
  const { uid, items } = job;
  const entities = items.map(({ id }, offset) => ({
    type: "custom_emoji",
    offset,
    length: 1,
    custom_emoji_id: id,
  }));
  try {
    const sent = await api.sendMessage({
      chat_id: uid,
      text: "✨".repeat(items.length),
      entities,
    });
    if (items.every(({ id }, i) => sent.entities?.[i]?.custom_emoji_id === id))
      return;
  } catch (error) {
    if (error.code !== 400) throw error;
  }
  const photo = new InputFile(preview(job.words, job.style), "preview.png", {
    type: "image/png",
  });
  await api.sendPhoto({ chat_id: uid, photo, caption: copy.preview });
}

export default async function (job) {
  const { uid, lang, words, style, items, token, status, attempt } = job;
  const lock = "job:" + uid;
  const copy = messages[lang];
  // Only the first continuation or delayed recovery can claim this step.
  const ticket = crypto.randomUUID();
  if (!(await kv.compareAndSwap(lock, token, ticket, { ttl: 300 })).ok) return;
  const nextJob = { ...job, token: ticket };
  const edit = async (text, reply_markup) => {
    try {
      await api.editMessageText({
        chat_id: uid,
        message_id: status,
        text,
        link_preview_options: { is_disabled: true },
        ...(reply_markup && { reply_markup }),
      });
    } catch (error) {
      if (error.code !== 400 || !/not modified/i.test(error.description))
        throw error;
    }
  };
  try {
    if (attempt > 3) throw Object.assign(Error("exhausted"), { code: 400 });
    const index = items.length;
    if (index < words.length) {
      // Telegram tasks are at-most-once. Arm recovery before contacting the Bot API.
      await tasks.enqueue(
        "publish",
        { ...nextJob, attempt: attempt + 1 },
        { delay: 35 },
      );
      const word = words[index];
      const prior = words.indexOf(word);
      const item = job.pendingKey
        ? await confirm({ api, kv }, job.pendingKey)
        : prior < index
          ? items[prior]
          : await publish({ api, kv, InputFile }, uid, word, style);
      if (item.pendingKey) {
        nextJob.pendingKey = item.pendingKey;
        // Show the first upload immediately, then keep one edit per word.
        if (index === 0) await edit(progress(copy, words, index, true));
        await tasks.enqueue(
          "publish",
          { ...nextJob, attempt: 0 },
          { delay: 1 },
        );
        return;
      }
      const next = [...items, item];
      const summary = progress(copy, words, next.length);
      if (next.length === words.length) {
        const links = [
          ...new Set(next.map((i) => "https://t.me/addemoji/" + i.name)),
        ];
        const bot = packOwner(item.name);
        const author = job.author ? "\n👤 " + copy.author + " · " + job.author : "";
        const buttons = links.map((link, i) => [{
          text: "↗️ " + copy.share + (links.length > 1 ? " " + (i + 1) : ""),
          url: "https://t.me/share/url?url=" + encodeURIComponent(link),
        }]);
        buttons.push([{ text: "@" + bot, url: "https://t.me/" + bot }]);
        await edit(summary + author + "\n\n" + links.join("\n"), {
          inline_keyboard: buttons,
        });
      } else await edit(summary);
      await tasks.enqueue(
        "publish",
        { ...nextJob, pendingKey: null, items: next, attempt: 0 },
        { delay: 1 },
      );
      return;
    }
    await deliver(job, copy);
  } catch (error) {
    const delay = error.parameters?.retry_after ?? 2 ** attempt;
    console.error(
      "publish",
      error.method ?? error.name,
      error.type ?? error.code ?? "failed",
    );
    if (
      attempt < 3 &&
      delay < 240 &&
      (!error.code || error.code === 429 || error.code >= 500)
    ) {
      try {
        // An older recovery must not bypass Telegram's retry_after.
        const retryToken = crypto.randomUUID();
        await tasks.enqueue(
          "publish",
          { ...nextJob, token: retryToken, attempt: attempt + 1 },
          { delay: Math.max(1, delay) },
        );
        await kv.compareAndSwap(lock, ticket, retryToken, { ttl: 300 });
        return;
      } catch {
        console.error("retry unavailable");
      }
    }
    if (!(await kv.compareAndSwap(lock, ticket, "failed", { ttl: 1 })).ok)
      return;
    await kv.delete(lock);
    if (items.length === words.length)
      await api.sendMessage({ chat_id: uid, text: copy.failed });
    else
      try {
        await edit(copy.failed);
      } catch {
        await api.sendMessage({ chat_id: uid, text: copy.failed });
      }
    return;
  }
  if ((await kv.compareAndSwap(lock, ticket, "done", { ttl: 1 })).ok)
    await kv.delete(lock);
}
