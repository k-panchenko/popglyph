import { api, kv, tasks } from "sdk";
import messages from "../lib/messages.js";
import { parse } from "../lib/request.js";
import { progress } from "../lib/progress.js";

export default async function (message) {
  const uid = message.from?.id;
  if (
    message.chat?.type !== "private" ||
    !uid ||
    message.chat.id !== uid ||
    message.from.is_bot
  )
    return;
  const language = message.from.language_code?.toLowerCase().split("-")[0];
  const lang = Object.hasOwn(messages, language) ? language : "en";
  const copy = messages[lang];
  const send = (text) => api.sendMessage({ chat_id: uid, text });
  if (/^\/start(?:@\w+)?(?:\s|$)/.test(message.text ?? "")) {
    const me = await api.getMe();
    const base = "https://app" + me.id + ".tgcloud.ai/";
    const url = base + "?launch=keyboard&lang=" + lang;
    const reply_markup = {
      resize_keyboard: true,
      keyboard: [[{ text: copy.create, web_app: { url } }]],
    };
    try {
      await api.sendPhoto({
        chat_id: uid,
        photo: base + "welcome.jpg",
        caption: copy.welcome,
        reply_markup,
      });
    } catch (error) {
      if (error.code !== 400) throw error;
      console.warn("welcome photo rejected", error.code);
      await api.sendMessage({ chat_id: uid, text: copy.welcome, reply_markup });
    }
    return;
  }
  if (!message.web_app_data) return;
  let request;
  try {
    request = parse(message.web_app_data.data);
  } catch {
    await send(copy.invalid);
    return;
  }
  const lock = "job:" + uid;
  const token = crypto.randomUUID();
  if (!(await kv.add(lock, token, { ttl: 300 }))) {
    await send(copy.busy);
    return;
  }
  try {
    const status = await api.sendMessage({
      chat_id: uid,
      text: progress(copy, request.words, 0),
      link_preview_options: { is_disabled: true },
    });
    await tasks.enqueue("publish", {
      uid,
      author: message.from.username
        ? "@" + message.from.username
        : message.from.first_name?.replace(/\s+/g, " ").trim() || "",
      token,
      lang,
      ...request,
      status: status.message_id,
      items: [],
      attempt: 0,
    });
  } catch (error) {
    await kv.delete(lock);
    console.error("queue", error.type ?? error.code ?? "failed");
    await send(copy.failed);
  }
}
