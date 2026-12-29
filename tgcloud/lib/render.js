import russo from "./russo.js";
import rubik from "./rubik.js";
import { png } from "./png.js";

export const fonts = { "default-bold": russo, rubik };
const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, true];

// Expand TrueType's implicit on-curve points and sample quadratic segments.
function contour(path, x) {
  const pts = [];
  for (let i = 0; i < path.length; i += 2) {
    const point = [x + (path[i] >> 1), path[i + 1], path[i] & 1];
    if (!point[2] && pts.length && !pts.at(-1)[2])
      pts.push(midpoint(pts.at(-1), point));
    pts.push(point);
  }
  if (!pts[0][2])
    pts.unshift(pts.at(-1)[2] ? pts.pop() : midpoint(pts.at(-1), pts[0]));
  pts.push(pts[0]);
  const line = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i];
    if (b[2]) {
      line.push(b);
      continue;
    }
    const a = pts[i - 1],
      c = pts[++i];
    for (let j = 1; j <= 8; j++) {
      const t = j / 8,
        u = 1 - t;
      line.push([
        u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
        u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
      ]);
    }
  }
  return line;
}

// Fill scanlines using the nonzero winding rule so counters and overlaps work.
function raster(word, s, edge, room, N) {
  const [letters, glyphs] = fonts[s.font];
  const paths = [];
  let advance = 0,
    left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const char of word) {
    const [width, parts] = glyphs[letters[char]];
    for (const part of parts) {
      const path = contour(part, advance);
      paths.push(path);
      for (const [x, y] of path) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    advance += width;
  }
  const scale = room / Math.max(right - left, bottom - top);
  const x0 =
    edge +
    (room - (right - left) * scale) * { left: 0, center: 0.5, right: 1 }[s.x];
  const height = (bottom - top) * scale;
  const y0 = edge + (room - height) * { top: 0, center: 0.5, bottom: 1 }[s.y];
  const rows = Array.from({ length: N }, () => []);
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1],
        [c, d] = path[i];
      const y1 = y0 + (b - top) * scale,
        y2 = y0 + (d - top) * scale;
      for (
        let y = Math.ceil(Math.min(y1, y2) - 0.5);
        y < Math.max(y1, y2) - 0.5;
        y++
      ) {
        const x =
          x0 + (a - left + ((c - a) * (y + 0.5 - y1)) / (y2 - y1)) * scale;
        rows[y].push([Math.ceil(x - 0.5), d > b ? 1 : -1]);
      }
    }
  }
  const dist = new Float32Array(N * N).fill(N);
  rows.forEach((row, y) => {
    let winding = 0,
      start = 0;
    for (const [x, sign] of row.sort((a, b) => a[0] - b[0])) {
      if (winding) dist.fill(0, y * N + start, y * N + x);
      start = x;
      winding += sign;
    }
  });
  return { dist, y0, height };
}

// Two passes approximate distance to the nearest ink pixel for outline and halo.
function distances(d, N) {
  for (const step of [1, -1]) {
    for (
      let i = step === 1 ? N + 1 : N * N - N - 2;
      i >= N + 1 && i < N * N - N - 1;
      i += step
    ) {
      if (!d[i]) continue;
      const above = i - step * N;
      d[i] = Math.min(
        d[i],
        d[i - step] + 1,
        d[above] + 1,
        d[above - 1] + Math.SQRT2,
        d[above + 1] + Math.SQRT2,
      );
    }
  }
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function pixelsFor(word, s, S) {
  const N = 100 * S;
  const stroke = s.stroke.enabled ? s.stroke.width * S : 0;
  const offset = s.shadow.enabled ? 3 * S : 0;
  const edge = S * (1 + s.padding + (s.glow ? 6 : 0)) + stroke;
  const { dist, y0, height } = raster(
    s.uppercase ? word.toUpperCase() : word,
    s,
    edge,
    N - edge * 2 - offset,
    N,
  );
  if (stroke || s.glow) distances(dist, N);
  const color = rgb(s.color),
    end = rgb(s.endColor),
    border = rgb(s.stroke.color);
  const sums = new Float32Array(40000);
  for (let y = 0; y < N; y++) {
    const ratio = Math.max(0, Math.min(1, (y - y0) / height));
    const fill = s.gradient
      ? color.map((v, k) => v + (end[k] - v) * ratio)
      : color;
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        d = dist[i];
      let ink = fill,
        opacity = 1;
      if (d > 0) {
        if (
          d <= stroke ||
          (offset &&
            x >= offset &&
            y >= offset &&
            dist[i - offset * (N + 1)] <= stroke)
        )
          ink = border;
        else if (s.glow && d - stroke < 6 * S) {
          ink = color;
          opacity = 0.75 * Math.exp(-((d - stroke) ** 2) / (8 * S * S));
        } else continue;
      }
      const j = (Math.floor(y / S) * 100 + Math.floor(x / S)) * 4;
      for (let k = 0; k < 3; k++) sums[j + k] += ink[k] * opacity;
      sums[j + 3] += opacity;
    }
  }
  const pixels = new Uint8ClampedArray(40000);
  for (let j = 0; j < pixels.length; j += 4) {
    const alpha = sums[j + 3];
    if (!alpha) continue;
    for (let k = 0; k < 3; k++) pixels[j + k] = sums[j + k] / alpha;
    pixels[j + 3] = (255 * alpha) / (S * S);
  }
  return new Uint8Array(pixels.buffer);
}

export function render(word, style) {
  return png(pixelsFor(word, style, 3), 100, 100);
}

export function preview(words, style) {
  const cols = Math.min(4, words.length),
    w = cols * 120,
    h = Math.ceil(words.length / cols) * 120;
  const image = new Uint8Array(w * h * 4).fill(244);
  for (let p = 3; p < image.length; p += 4) image[p] = 255;
  words.forEach((word, index) => {
    const tile = pixelsFor(word, style, 1);
    const left = (index % cols) * 120 + 10,
      top = Math.floor(index / cols) * 120 + 10;
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++) {
        const i = (100 * y + x) * 4,
          j = ((top + y) * w + left + x) * 4;
        const alpha = tile[i + 3] / 255;
        for (let k = 0; k < 3; k++)
          image[j + k] = 244 * (1 - alpha) + tile[i + k] * alpha;
      }
  });
  return png(image, w, h);
}
