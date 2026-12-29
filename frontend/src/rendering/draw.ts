import type { Style, Motion } from "../model";
export function draw(
  c: CanvasRenderingContext2D,
  word: string,
  s: Style,
  a: Motion,
  phase: number,
) {
  const k = c.canvas.width / 100;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 100, 100);
  c.save();
  const p = phase * Math.PI * 2,
    wave = (1 - Math.cos(p)) * 0.5 * a.intensity;
  if (a.type === "pulse") {
    c.translate(50, 50);
    c.scale(1 - 0.24 * wave, 1 - 0.24 * wave);
    c.translate(-50, -50);
  }
  if (a.type === "shake") c.translate(6 * a.intensity * Math.sin(3 * p), 0);
  if (a.type === "bounce") c.translate(0, 6 * a.intensity * Math.cos(p));
  if (a.type === "fade") c.globalAlpha = 1 - 0.85 * wave;
  const text = s.uppercase ? word.toUpperCase() : word;
  const font = s.font === "rubik" ? "Rubik" : "Russo";
  const glow = s.glow || a.type === "glow";
  const stroke = s.stroke.enabled ? s.stroke.width : 0,
    shadow = s.shadow.enabled ? 3 : 0;
  const edge =
    1 +
    s.padding +
    (glow ? 6 : 0) +
    (["shake", "bounce"].includes(a.type) ? 6 : 0) +
    stroke;
  const room = 100 - 2 * edge - shadow;
  c.font = "200px " + font;
  const m = c.measureText(text);
  const size =
    (200 * room) /
    Math.max(
      1,
      m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
    );
  c.font = size + "px " + font;
  const r = c.measureText(text);
  const x =
    edge +
    (room - r.actualBoundingBoxLeft - r.actualBoundingBoxRight) *
      { left: 0, center: 0.5, right: 1 }[s.x] +
    r.actualBoundingBoxLeft;
  const h = r.actualBoundingBoxAscent + r.actualBoundingBoxDescent;
  const top = edge + (room - h) * { top: 0, center: 0.5, bottom: 1 }[s.y];
  const y = top + r.actualBoundingBoxAscent;
  let color = s.color;
  if (a.type === "rainbow") {
    const rgb = [0, 4, 2].map((n, i) => {
      const v = (n + 6 * phase) % 6;
      return Math.round(
        (1 - 0.85 * Math.max(0, Math.min(v, 4 - v, 1))) * 255 * a.intensity +
          parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) * (1 - a.intensity),
      );
    });
    color = "rgb(" + rgb.join(",") + ")";
  }
  c.lineJoin = "round";
  c.lineWidth = 2 * stroke;
  function paint(fill: string | CanvasGradient, border: string, d = 0) {
    c.strokeStyle = border;
    c.fillStyle = fill;
    if (stroke) c.strokeText(text, x + d, y + d);
    c.fillText(text, x + d, y + d);
  }
  if (glow) {
    c.save();
    c.shadowColor = color;
    c.shadowBlur = 4 * k;
    c.globalAlpha *= a.type === "glow" ? 0.18 + 0.82 * wave : 0.95;
    paint(color, color);
    c.restore();
  }
  if (shadow) paint(s.stroke.color, s.stroke.color, shadow);
  const gradient = c.createLinearGradient(0, top, 0, top + h);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, s.endColor);
  paint(s.gradient ? gradient : color, s.stroke.color);
  c.restore();
}
