// Count confirmed positions, including repeated words, rather than uploads.
export function progress(copy, words, count, checking = false) {
  const total = words.length;
  const filled = Math.floor((count * 10) / total);
  const bar = "▰".repeat(filled) + "▱".repeat(10 - filled);
  const meter = bar + "  " + Math.floor((count * 100) / total) + "%";
  if (count === total) return `✅ ${copy.done} · ${count}/${total}\n${meter}`;
  const stage = checking ? "🔎 " + copy.checking : "🎨 " + copy.creating;
  return `${stage} «${words[count]}»\n${meter} · ${count}/${total}`;
}
