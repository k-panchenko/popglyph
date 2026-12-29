// PNG RGBA with stored DEFLATE blocks. The Telegram runtime has no zlib.
function u32(n) {
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}
function chunk(name, data) {
  const out = new Uint8Array(data.length + 12);
  out.set(u32(data.length));
  for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i);
  out.set(data, 8);
  let crc = -1;
  for (let i = 4; i < out.length - 4; i++) {
    crc ^= out[i];
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  out.set(u32(~crc), out.length - 4);
  return out;
}
export function png(rgba, w, h) {
  const stride = w * 4;
  const rows = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++)
    rows.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const stream = [120, 1];
  let a = 1,
    b = 0;
  for (let i = 0; i < rows.length; i += 65535) {
    const n = Math.min(65535, rows.length - i);
    stream.push(
      Number(i + n === rows.length),
      n & 255,
      n >> 8,
      ~n & 255,
      (~n >> 8) & 255,
    );
    for (let j = i; j < i + n; j++) {
      stream.push(rows[j]);
      a = (a + rows[j]) % 65521;
      b = (b + a) % 65521;
    }
  }
  stream.push(...u32((b << 16) | a));
  const parts = [
    [137, 80, 78, 71, 13, 10, 26, 10],
    chunk("IHDR", [...u32(w), ...u32(h), 8, 6, 0, 0, 0]),
    chunk("IDAT", stream),
    chunk("IEND", []),
  ];
  const result = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let pos = 0;
  for (const part of parts) {
    result.set(part, pos);
    pos += part.length;
  }
  return result;
}
