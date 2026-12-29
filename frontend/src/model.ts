import { translator, type Label } from "./i18n";
import glyphs from "../../shared/glyphs.json";
import Ajv from "ajv";
import schema from "../../shared/schemas/request.json";

export type Style = {
  font: "default-bold" | "rubik";
  uppercase: boolean;
  color: string;
  stroke: { enabled: boolean; color: string; width: number };
  shadow: { enabled: boolean };
  glow: boolean;
  gradient: boolean;
  endColor: string;
  padding: number;
  x: "left" | "center" | "right";
  y: "top" | "center" | "bottom";
};
export const motions = {
  none: "None",
  pulse: "Pulse",
  shake: "Shake",
  bounce: "Bounce",
  rainbow: "Rainbow",
  glow: "Glow",
  fade: "Fade",
} as const;
export type Motion = {
  type: keyof typeof motions;
  duration: number;
  fps: number;
  intensity: number;
};
export type Payload = {
  version: 1;
  action: "generate_emoji_pack";
  text: string;
  style: Style;
  animation: Motion;
};

export const palette = [
  "#8754ff",
  "#ff528d",
  "#ff4c42",
  "#ffbb17",
  "#35d299",
  "#3692ff",
  "#ffffff",
  "#201e29",
];
function preset(
  name: Label,
  background: string,
  color: string,
  outline: string,
  width: number,
  extra: Partial<Style> = {},
) {
  const style: Style = {
    font: "default-bold",
    uppercase: true,
    color,
    stroke: { enabled: !!width, color: outline, width },
    shadow: { enabled: true },
    padding: 2,
    gradient: false,
    glow: false,
    endColor: "#ff478f",
    x: "center",
    y: "center",
    ...extra,
  };
  return { name, background, style };
}
export const presets = [
  preset("Pop art", "#ece5ff", palette[0], "#231933", 2),
  preset("Comic", "#fff1c8", "#ffce21", "#371d1a", 2, { font: "rubik" }),
  preset("Neon", "#29233e", "#67ffdf", "#16f2e7", 0, {
    glow: true,
    shadow: { enabled: false },
  }),
  preset("Candy", "#ffe2ed", "#ff68a3", "#ffffff", 3),
  preset("Fire", "#ffe5d6", "#ffcc25", "#a92a22", 1, {
    gradient: true,
    endColor: "#ff3525",
  }),
  preset("Mono", "#e6e8ed", "#21212c", "#ffffff", 2, {
    shadow: { enabled: false },
    font: "rubik",
  }),
];
export const initial: Payload = {
  version: 1,
  action: "generate_emoji_pack",
  text: "You got this!",
  style: presets[0].style,
  animation: { type: "none", duration: 1.5, fps: 30, intensity: 0.7 },
};
export function split(text: string) {
  return text
    .normalize("NFC")
    .split(/[\s\u0085]+/u)
    .filter(Boolean);
}
const valid = new Ajv({ multipleOfPrecision: 8 }).compile<Payload>(schema);
export function serialize(data: Payload, t = translator("en")) {
  const raw = JSON.stringify(data);
  if (new TextEncoder().encode(raw).length > 4096)
    throw Error(t("Requests cannot exceed 4096 bytes."));
  const words = split(data.text);
  if (!words.length) throw Error(t("Enter a phrase."));
  if ([...data.text].length > 240) throw Error(t("Use up to 240 characters."));
  if (words.length > 12) throw Error(t("Use up to 12 words."));
  if (words.some((w) => [...w].length > 32))
    throw Error(t("Use up to 32 characters per word."));
  if (!valid(data)) throw Error(t("Check your style and animation settings."));
  const chars = words.join("");
  const missing = [
    ...(data.style.uppercase ? chars.toUpperCase() : chars),
  ].find((c) => !glyphs[data.style.font].includes(c));
  if (missing)
    throw Error(
      t("This font doesn't support “{char}”.").replace("{char}", missing),
    );
  return raw;
}
export function restore(): Payload {
  try {
    const saved = localStorage.getItem("editor-v1");
    if (saved) {
      const value = JSON.parse(saved);
      const data = {
        ...initial,
        style: value.style,
        animation: value.animation,
      };
      serialize(data);
      return { ...data, style: { ...initial.style, ...data.style } };
    }
  } catch {
    return initial;
  }
  return initial;
}
