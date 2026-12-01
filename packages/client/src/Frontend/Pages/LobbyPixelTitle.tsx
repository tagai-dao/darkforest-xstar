import { useEffect, useRef, useState } from "react";
import styled from "styled-components";

const letters: Record<string, number[]> = {
  A: [6, 9, 9, 15, 9, 9, 9],
  D: [14, 9, 9, 9, 9, 9, 14],
  E: [15, 8, 8, 14, 8, 8, 15],
  F: [15, 8, 8, 14, 8, 8, 8],
  K: [9, 10, 12, 8, 12, 10, 9],
  N: [9, 13, 13, 11, 11, 9, 9],
  O: [6, 9, 9, 9, 9, 9, 6],
  P: [14, 9, 9, 14, 8, 8, 8],
  R: [14, 9, 9, 14, 12, 10, 9],
  S: [7, 8, 8, 6, 1, 1, 14],
  T: [15, 4, 4, 4, 4, 4, 4],
  U: [9, 9, 9, 9, 9, 9, 6],
};

const glyphWidth = 4;
const glyphHeight = 7;
const letterAdvance = glyphWidth + 1;
const wordGap = 2;
const lines = [
  {
    text: "DARK FOREST",
    top: 0,
    step: 8,
    start: [238, 250, 255],
    end: [119, 201, 255],
  },
  {
    text: "PUNK",
    top: 67,
    step: 10,
    start: [170, 255, 222],
    end: [64, 176, 255],
  },
];

function columns(text: string) {
  return (
    Array.from(text).reduce(
      (total, character) =>
        total + (character === " " ? wordGap : letterAdvance),
      0,
    ) - 1
  );
}

const width = Math.max(...lines.map(({ text, step }) => columns(text) * step));
const height = Math.max(
  ...lines.map(({ top, step }) => top + glyphHeight * step),
);

function makePixels({ text, top, step, start, end }: (typeof lines)[number]) {
  let column = 0;
  const lastColumn = columns(text) - 1;
  return Array.from(text).flatMap((character) => {
    if (character === " ") {
      column += wordGap;
      return [];
    }

    const left = column * step;
    column += letterAdvance;
    const pixels = letters[character].flatMap((row, y) =>
      Array.from({ length: glyphWidth }, (_, x) => x)
        .filter((x) => (row & (1 << (glyphWidth - 1 - x))) !== 0)
        .map((x) => {
          const horizontal = (left / step + x) / lastColumn;
          const blend = horizontal * 0.87 + (y / (glyphHeight - 1)) * 0.13;
          const color = start.map((channel, i) =>
            Math.round(channel + (end[i] - channel) * blend),
          );
          return {
            x: left + x * step,
            y: top + y * step,
            color: `rgb(${color.join(", ")})`,
            // Leave isolated stem pixels intact and never hide neighbors.
            flicker: (row & (row - 1)) !== 0 && (x + y * 2) % 3 === 1,
          };
        }),
    );
    const candidates = pixels.flatMap((pixel, i) => (pixel.flicker ? [i] : []));
    return { pixels, candidates, size: step - 1 };
  });
}

const glyphs = lines.flatMap(makePixels);
const flickerGlyphs = glyphs.filter((glyph) => glyph.candidates.length > 1);
const randomIndex = (length: number) => Math.floor(Math.random() * length);

const PixelSurface = styled.canvas`
  display: block;
  width: 100%;
  max-width: 560px;
  height: auto;
  image-rendering: pixelated;
  filter: drop-shadow(0 0 13px rgb(103 226 247 / 25%));
`;

export function LobbyPixelTitle() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) {
      setFallback(true);
      return;
    }

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hidden = new Map(
      flickerGlyphs.map((glyph) => [
        glyph,
        glyph.candidates.slice(1, glyph.candidates.length >= 5 ? 3 : 2),
      ]),
    );
    let timer: number | undefined;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      for (const glyph of glyphs) {
        const off = hidden.get(glyph);
        glyph.pixels.forEach((pixel, index) => {
          if (off?.includes(index)) return;
          context.fillStyle = pixel.color;
          context.fillRect(pixel.x, pixel.y, glyph.size, glyph.size);
        });
      }
    };

    const flicker = () => {
      const first = randomIndex(flickerGlyphs.length);
      const second =
        (first + 1 + randomIndex(flickerGlyphs.length - 1)) %
        flickerGlyphs.length;
      for (const index of [first, second]) {
        const glyph = flickerGlyphs[index];
        const off = hidden.get(glyph);
        if (!off) continue;
        const available = glyph.candidates.filter(
          (pixel) => !off.includes(pixel),
        );
        off[randomIndex(off.length)] = available[randomIndex(available.length)];
      }
      draw();
    };

    const syncPlayback = () => {
      window.clearInterval(timer);
      if (!motion.matches && !document.hidden) {
        timer = window.setInterval(flicker, 125);
      }
    };

    draw();
    syncPlayback();
    motion.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      window.clearInterval(timer);
      motion.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, []);

  return fallback ? (
    <span aria-hidden="true">DARK FOREST PUNK</span>
  ) : (
    <PixelSurface
      ref={canvas}
      width={width}
      height={height}
      aria-hidden="true"
    />
  );
}
