import { readFileSync, accessSync } from "node:fs";
import { resolve, dirname } from "node:path";
import assert from "node:assert/strict";
const html = readFileSync("dist/index.html", "utf8");
const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:css|js))"/g)].map(
  (m) => m[1],
);
assert.equal(assets.length, 2);
for (const name of assets) {
  assert.ok(
    new URL(name, "https://user.github.io/demo/").pathname.startsWith("/demo/"),
  );
  accessSync(resolve("dist", name));
  if (name.endsWith(".css")) {
    const css = readFileSync(resolve("dist", name), "utf8");
    const fonts = [...css.matchAll(/url\(([^)]+\.ttf)\)/g)];
    assert.equal(fonts.length, 3);
    for (const [, font] of fonts) {
      assert.ok(font.startsWith("../"));
      accessSync(resolve("dist", dirname(name), font));
    }
  }
}
