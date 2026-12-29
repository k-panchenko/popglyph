import { useEffect, useRef } from "react";
import { draw } from "../rendering/draw";
import type { Style, Motion } from "../model";
export function Tile({
  word,
  style,
  animation,
  paused = false,
}: {
  word: string;
  style: Style;
  animation: Motion;
  paused?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    let id = 0,
      dead = false;
    const animate = animation.type !== "none" && !paused;
    function frame(t: number) {
      if (dead || !ctx) return;
      draw(
        ctx,
        word,
        style,
        animation,
        animate ? (t / (animation.duration * 1000)) % 1 : 0,
      );
      if (animate) id = requestAnimationFrame(frame);
    }
    Promise.all(
      ["Russo", "Rubik"].map((font) => document.fonts.load("100px " + font)),
    ).then(() => frame(performance.now()));
    return () => {
      dead = true;
      cancelAnimationFrame(id);
    };
  }, [word, style, animation, paused]);
  return <canvas aria-label={word} ref={ref} width="400" height="400" />;
}
