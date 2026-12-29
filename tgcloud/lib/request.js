import schema from "./contract.js";
import { fonts } from "./render.js";

// Only the field types and constraints emitted by the shared v1 schema.
function check(value, rule) {
  if (rule.$ref) return check(value, schema.$defs[rule.$ref.split("/").pop()]);
  if (rule.const !== undefined) return value === rule.const;
  if (rule.enum) return rule.enum.includes(value);
  switch (rule.type) {
    case "object":
      if (!value || typeof value !== "object" || Array.isArray(value))
        return false;
      if (Object.keys(value).some((k) => !Object.hasOwn(rule.properties, k)))
        return false;
      for (const [name, field] of Object.entries(rule.properties)) {
        if (!Object.hasOwn(value, name) && Object.hasOwn(field, "default"))
          value[name] = field.default;
        if (!check(value[name], field)) return false;
      }
      return true;
    case "integer":
    case "number":
      return (
        Number.isFinite(value) &&
        (rule.type === "number" || Number.isInteger(value)) &&
        value >= rule.minimum &&
        value <= rule.maximum &&
        (!rule.multipleOf || Number.isInteger(value * 10))
      );
    case "string":
      return (
        typeof value === "string" &&
        (rule.pattern
          ? new RegExp(rule.pattern).test(value)
          : value.length >= rule.minLength &&
            [...value].length <= rule.maxLength)
      );
    case "boolean":
      return typeof value === "boolean";
    default:
      return false;
  }
}

export function parse(raw) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).length > 4096)
    throw Error("invalid");
  const request = JSON.parse(raw);
  if (!check(request, schema)) throw Error("invalid");
  const { style, text, animation } = request;
  const words = text
    .normalize("NFC")
    .split(/[\s\u0085]+/u)
    .filter(Boolean);
  if (
    !words.length ||
    words.length > 12 ||
    words.some((w) => [...w].length > 32)
  )
    throw Error("invalid");
  const chars = words.join("");
  if (
    [...(style.uppercase ? chars.toUpperCase() : chars)].some(
      (c) => !Object.hasOwn(fonts[style.font][0], c),
    )
  )
    throw Error("invalid");
  if (animation.type !== "none") throw Error("animated");
  return { words, style };
}
