// Count confirmed positions, including repeated words, rather than uploads.
export function progress(copy, words, count, checking = false) {
  const total = words.length;
  const segments = 9;
  const filled = Math.round((count * segments) / total);
  const bar = "🟩".repeat(filled) + "⬜️".repeat(segments - filled);
  const meter = `${bar}\n${Math.floor((count * 100) / total)}% · ${count}/${total}`;
  if (count === total) return `✅ ${copy.done}\n${meter}`;
  const stage = checking ? "🔎 " + copy.checking : "🎨 " + copy.creating;
  return `${stage} «${words[count]}»\n${meter}`;
}
