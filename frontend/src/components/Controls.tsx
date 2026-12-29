import type { Label } from "../i18n";
import { useState } from "react";
import { Palette, Type, Zap, Check, Pipette } from "lucide-react";
import { presets, palette, motions, type Style, type Motion } from "../model";
function Range({
  label,
  value,
  min = 0,
  max,
  step = 1,
  change,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  change: (v: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
      <output>{value}</output>
    </label>
  );
}
export function Controls({
  staticOnly,
  t,
  s,
  a,
  update,
  motion,
}: {
  staticOnly: boolean;
  t: (label: Label) => string;
  s: Style;
  a: Motion;
  update: (v: Partial<Style>) => void;
  motion: (v: Partial<Motion>) => void;
}) {
  const [tab, set] = useState(0);
  const tabs = [t("Styles"), t("Text"), t("Animation")];
  const colors = (
    <>
      <h3>{t("Text color")}</h3>
      <div className="colors">
        {palette.map((c) => (
          <button
            type="button"
            aria-label={c}
            aria-pressed={c === s.color}
            key={c}
            style={{ background: c }}
            onClick={() => update({ color: c })}
          />
        ))}
        <label className="custom">
          <Pipette size={17} />
          <input
            aria-label={t("Custom color")}
            type="color"
            value={s.color}
            onChange={(e) => update({ color: e.target.value })}
          />
        </label>
      </div>
    </>
  );
  return (
    <>
      <nav className={staticOnly ? "static-tabs" : undefined}>
        {(staticOnly ? [Palette, Type] : [Palette, Type, Zap]).map(
          (Icon, i) => (
            <button key={i} aria-pressed={tab === i} onClick={() => set(i)}>
              <Icon size={17} />
              {tabs[i]}
            </button>
          ),
        )}
      </nav>
      {tab === 0 && (
        <>
          <h3>{t("Presets")}</h3>
          <div className="grid">
            {presets.map(({ name, background, style }) => {
              const active =
                JSON.stringify({ ...s, color: style.color }) ===
                JSON.stringify(style);
              return (
                <button
                  key={t(name)}
                  onClick={() => update(style)}
                  aria-pressed={active}
                >
                  <span style={{ background }}>
                    <b
                      style={{
                        color: style.color,
                        WebkitTextStroke:
                          style.stroke.width * 1.6 + "px " + style.stroke.color,
                        textShadow: style.glow
                          ? "0 0 12px #00ffc8"
                          : style.shadow.enabled
                            ? "2px 3px " + style.stroke.color
                            : "none",
                        fontFamily: style.font === "rubik" ? "Rubik" : "Russo",
                        ...(style.gradient
                          ? {
                              background: "linear-gradient(#ffdb37,#ff3525)",
                              backgroundClip: "text",
                              color: "transparent",
                              textShadow: "none",
                            }
                          : {}),
                      }}
                    >
                      Aa
                    </b>
                    {active && (
                      <i>
                        <Check size={13} strokeWidth={3} />
                      </i>
                    )}
                  </span>
                  {t(name)}
                </button>
              );
            })}
          </div>
          {colors}
        </>
      )}
      {tab === 1 && (
        <div className="fields">
          <label>
            {t("Font")}
            <select
              value={s.font}
              onChange={(e) =>
                update({ font: e.target.value as Style["font"] })
              }
            >
              <option value="default-bold">Russo One</option>
              <option value="rubik">Rubik Mono One</option>
            </select>
          </label>
          {colors}
          {(["uppercase", "gradient", "glow", "shadow"] as const).map(
            (key, i) => (
              <label key={key}>
                {[t("Uppercase"), t("Gradient"), t("Glow"), t("Shadow")][i]}
                <input
                  type="checkbox"
                  checked={key === "shadow" ? s.shadow.enabled : s[key]}
                  onChange={(e) =>
                    update(
                      key === "shadow"
                        ? { shadow: { enabled: e.target.checked } }
                        : { [key]: e.target.checked },
                    )
                  }
                />
              </label>
            ),
          )}
          {s.gradient && (
            <label>
              {t("End color")}
              <input
                type="color"
                value={s.endColor}
                onChange={(e) => update({ endColor: e.target.value })}
              />
            </label>
          )}
          <Range
            label={t("Outline")}
            value={s.stroke.width}
            max={5}
            change={(width) =>
              update({ stroke: { ...s.stroke, width, enabled: !!width } })
            }
          />
          <label>
            {t("Outline and shadow color")}
            <input
              type="color"
              value={s.stroke.color}
              onChange={(e) =>
                update({ stroke: { ...s.stroke, color: e.target.value } })
              }
            />
          </label>
          <Range
            label={t("Padding")}
            value={s.padding}
            max={14}
            change={(padding) => update({ padding })}
          />
          {(["x", "y"] as const).map((key, i) => (
            <label key={key}>
              {i ? t("Vertical alignment") : t("Horizontal alignment")}
              <select
                value={s[key]}
                onChange={(e) => update({ [key]: e.target.value })}
              >
                {(i
                  ? ["top", "center", "bottom"]
                  : ["left", "center", "right"]
                ).map((v, n) => (
                  <option key={v} value={v}>
                    {
                      (i
                        ? [t("Top"), t("Center"), t("Bottom")]
                        : [t("Left"), t("Center"), t("Right")])[n]
                    }
                  </option>
                ))}
              </select>
            </label>
          ))}
          <small>{t("Text scales to fit each emoji.")}</small>
        </div>
      )}
      {tab === 2 && (
        <div className="fields">
          <div className="motions">
            {Object.entries(motions).map(([v, name]) => (
              <button
                key={v}
                aria-pressed={v === a.type}
                onClick={() => motion({ type: v as Motion["type"] })}
              >
                {t(name)}
              </button>
            ))}
          </div>
          {a.type !== "none" && (
            <>
              <Range
                label={t("Duration (s)")}
                min={0.5}
                max={3}
                step={0.1}
                value={a.duration}
                change={(duration) => motion({ duration })}
              />
              <Range
                label={t("Intensity (%)")}
                max={100}
                value={Math.round(a.intensity * 100)}
                change={(v) => motion({ intensity: v / 100 })}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}
