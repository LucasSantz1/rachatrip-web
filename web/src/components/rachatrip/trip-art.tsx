"use client";

import { useId } from "react";
import { searchable } from "@/lib/format";
import { cn } from "@/lib/utils";

// Cartão-postal ilustrado para viagens sem foto. A cena vem do nome e do
// destino (praia, serra, cidade ou campo) e a hora do dia vem de um hash
// do id, para que cada viagem tenha sempre a mesma imagem.

type Scene = "beach" | "mountain" | "city" | "fields";
type Time = "morning" | "day" | "golden" | "dusk" | "night";

interface Palette {
  sky: [string, string, string];
  sun: string;
  far: string;
  mid: string;
  near: string;
  water: [string, string];
  sand: string;
  city: string;
  cloud: string;
}

const palettes: Record<Time, Palette> = {
  morning: { sky: ["#7cc8ff", "#bfe4ff", "#ffe9c9"], sun: "#fff4d6", far: "#9ec4dc", mid: "#6fae8f", near: "#2f7d5a", water: ["#3cb6da", "#1a7fb4"], sand: "#f3ddb0", city: "#7f9fbc", cloud: "#ffffff" },
  day: { sky: ["#2f8fff", "#79c0ff", "#d6efff"], sun: "#fff7c2", far: "#86b2d6", mid: "#5aa577", near: "#2a7a4c", water: ["#19b7cc", "#0a70ad"], sand: "#f6e3b8", city: "#5b7ea6", cloud: "#ffffff" },
  golden: { sky: ["#ff7a59", "#ffae73", "#ffdca3"], sun: "#fff1c9", far: "#c98a7d", mid: "#9a6b62", near: "#5b4351", water: ["#f2a27b", "#b4646d"], sand: "#f6c99a", city: "#8c5b66", cloud: "#ffe1c6" },
  dusk: { sky: ["#2a2766", "#7d4f97", "#f28b86"], sun: "#ffcf9e", far: "#5c4d8c", mid: "#3e3671", near: "#221d47", water: ["#6c5ca6", "#2a2766"], sand: "#c79a9c", city: "#352d63", cloud: "#f6b6b0" },
  night: { sky: ["#050f26", "#13295a", "#2b4f86"], sun: "#f5f1df", far: "#1d3461", mid: "#14284a", near: "#0a1631", water: ["#1a3767", "#0a1631"], sand: "#33456a", city: "#111f3e", cloud: "#2b4677" },
};

const times: Time[] = ["morning", "day", "golden", "dusk", "night"];

const sceneWords: [Scene, RegExp][] = [
  ["beach", /praia|ilha|mar\b|litoral|floripa|florianopolis|bahia|nordeste|caribe|beach|ubatuba|buzios|paraty|noronha|maceio|porto seguro|cancun|jeri|natal|recife|salvador|ilhabela|guaruja|arraial|maragogi|costa/],
  ["mountain", /serra|montanha|campos do jordao|gramado|canela|monte|chapada|patagonia|andes|alpes|trilha|cachoeira|sapucai|bariloche|neve|pico|ski|mantiqueira|petropolis|itatiaia/],
  ["city", /sao paulo|\brio\b|cidade|\bsp\b|paris|londres|london|nova york|new york|toquio|buenos aires|lisboa|roma|madrid|berlim|curitiba|porto alegre|brasilia|santiago|belo horizonte|\bbh\b|show|congresso|evento/],
  ["fields", /fazenda|sitio|campo|interior|vinicola|vinho|chacara|rancho|roca|pousada rural/],
];

function hash(text: string) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function generator(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sceneFor(trip: { id: string; name: string; destination?: string }): { scene: Scene; time: Time; seed: number } {
  const text = searchable(`${trip.name} ${trip.destination ?? ""}`);
  const seed = hash(trip.id + trip.name);
  const match = sceneWords.find(([, pattern]) => pattern.test(text));
  const scenes: Scene[] = ["beach", "mountain", "city", "fields"];
  return { scene: match?.[0] ?? scenes[seed % scenes.length], time: times[(seed >>> 3) % times.length], seed };
}

/** Linha de relevo de x=0 a x=400, fechada até a base da imagem. */
function ridge(random: () => number, base: number, amplitude: number, steps: number, sharp: boolean) {
  const step = 400 / steps;
  const points = Array.from({ length: steps + 1 }, (_, index) => {
    const edge = index === 0 || index === steps;
    const x = index * step + (edge ? 0 : (random() - 0.5) * step * 0.55);
    if (!sharp) return [x, base - random() * amplitude];
    const peak = index % 2 === 1;
    return [x, base - amplitude * (peak ? 0.62 + random() * 0.38 : 0.08 + random() * 0.3)];
  });
  let d = `M0 240 L0 ${points[0][1].toFixed(1)}`;
  if (sharp) {
    for (const [x, y] of points.slice(1)) d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
  } else {
    for (let index = 1; index < points.length; index++) {
      const [px, py] = points[index - 1];
      const [x, y] = points[index];
      d += ` Q${px.toFixed(1)} ${py.toFixed(1)} ${((px + x) / 2).toFixed(1)} ${((py + y) / 2).toFixed(1)}`;
    }
    d += ` L400 ${points[points.length - 1][1].toFixed(1)}`;
  }
  return d + " L400 240 Z";
}

/** Clareia (valor positivo) ou escurece (negativo) uma cor hexadecimal. */
function shade(hex: string, amount: number) {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const current = (value >> shift) & 255;
    const target = amount > 0 ? 255 : 0;
    return Math.round(current + (target - current) * Math.abs(amount));
  };
  return `rgb(${channel(16)} ${channel(8)} ${channel(0)})`;
}

/** Camada de relevo com gradiente vertical (luz no topo, sombra na base). */
function Layer({ id, d, color, opacity = 1 }: { id: string; d: string; color: string; opacity?: number }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(color, 0.1)} />
          <stop offset="1" stopColor={shade(color, -0.22)} />
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${id})`} opacity={opacity} />
    </>
  );
}

function Cloud({ x, y, scale, color }: { x: number; y: number; scale: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={color} opacity={0.85}>
      <ellipse cx="0" cy="0" rx="26" ry="9" />
      <ellipse cx="-10" cy="-6" rx="12" ry="10" />
      <ellipse cx="8" cy="-9" rx="15" ry="12" />
    </g>
  );
}

function Palm({ x, base, height, color, flip }: { x: number; base: number; height: number; color: string; flip: boolean }) {
  const top = base - height;
  const lean = flip ? -14 : 14;
  return (
    <g fill="none" stroke={color} strokeLinecap="round">
      <path d={`M${x} ${base} Q${x + lean * 0.2} ${base - height * 0.55} ${x + lean} ${top}`} strokeWidth="3.4" />
      <g fill={color} stroke="none" transform={`translate(${x + lean} ${top})`}>
        {[-150, -110, -70, -30, 10, 40].map((angle) => (
          <path key={angle} transform={`rotate(${angle})`} d="M0 0 Q14 -7 30 2 Q15 -1 0 3 Z" />
        ))}
      </g>
    </g>
  );
}

export function TripArt({
  trip,
  className,
  detail = true,
}: {
  trip: { id: string; name: string; destination?: string };
  className?: string;
  /** Desliga elementos pequenos em miniaturas. */
  detail?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const { scene, time, seed } = sceneFor(trip);
  const palette = palettes[time];
  const random = generator(seed);
  const sunX = 70 + random() * 260;
  const sunY = time === "golden" || time === "dusk" ? 112 + random() * 14 : 46 + random() * 26;
  const night = time === "night";

  const stars = night && detail
    ? Array.from({ length: 34 }, () => ({ x: random() * 400, y: random() * 130, r: 0.4 + random() * 1.1, o: 0.4 + random() * 0.6 }))
    : [];
  const clouds = !night && detail
    ? Array.from({ length: 3 }, (_, index) => ({ x: 40 + index * 130 + random() * 60, y: 30 + random() * 40, s: 0.7 + random() * 0.7 }))
    : [];

  return (
    <svg
      viewBox="0 0 400 240"
      preserveAspectRatio="xMidYMid slice"
      className={cn("block size-full", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.sky[0]} />
          <stop offset="0.55" stopColor={palette.sky[1]} />
          <stop offset="1" stopColor={palette.sky[2]} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`}>
          <stop offset="0" stopColor={palette.sun} stopOpacity="0.9" />
          <stop offset="0.25" stopColor={palette.sun} stopOpacity="0.45" />
          <stop offset="1" stopColor={palette.sun} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`water-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.water[0]} />
          <stop offset="1" stopColor={palette.water[1]} />
        </linearGradient>
        <linearGradient id={`haze-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.5" stopColor={palette.sky[2]} stopOpacity="0" />
          <stop offset="1" stopColor={palette.sky[2]} stopOpacity="0.55" />
        </linearGradient>
      </defs>

      <rect width="400" height="240" fill={`url(#sky-${uid})`} />
      {stars.map((star, index) => (
        <circle key={index} cx={star.x} cy={star.y} r={star.r} fill="#fff" opacity={star.o} />
      ))}
      <circle cx={sunX} cy={sunY} r="90" fill={`url(#glow-${uid})`} />
      {night ? (
        <g>
          <circle cx={sunX} cy={sunY} r="15" fill={palette.sun} />
          <circle cx={sunX + 7} cy={sunY - 5} r="13" fill={palette.sky[0]} />
        </g>
      ) : (
        <circle cx={sunX} cy={sunY} r="17" fill={palette.sun} />
      )}
      {clouds.map((cloud, index) => (
        <Cloud key={index} x={cloud.x} y={cloud.y} scale={cloud.s} color={palette.cloud} />
      ))}

      {scene === "beach" && (
        <g>
          <Layer id={`b1-${uid}`} d={ridge(random, 138, 26, 8, false)} color={palette.far} opacity={0.92} />
          <rect y="140" width="400" height="100" fill={`url(#water-${uid})`} />
          {detail && (
            <g stroke={palette.sun} strokeLinecap="round" opacity="0.55">
              {[0, 1, 2, 3].map((index) => (
                <line key={index} x1={sunX - 20 + index * 6} x2={sunX + 8 - index * 4} y1={150 + index * 9} y2={150 + index * 9} strokeWidth={2.4 - index * 0.4} />
              ))}
            </g>
          )}
          <g fill="none" stroke="#ffffff" strokeLinecap="round" opacity="0.5" strokeWidth="1.6">
            <path d="M210 178 q12 -5 24 0 t24 0 t24 0" />
            <path d="M280 196 q14 -6 28 0 t28 0 t28 0" />
            {detail && <path d="M170 160 q10 -4 20 0 t20 0" />}
          </g>
          <path d="M0 240 L0 176 Q70 168 140 190 Q220 214 300 222 Q360 228 400 232 L400 240 Z" fill={palette.sand} />
          <path d="M0 240 L0 150 Q40 128 86 150 Q120 166 150 198 Q170 222 196 240 Z" fill={palette.near} />
          <path d="M0 240 L0 170 Q30 160 62 176 Q92 194 108 240 Z" fill={palette.mid} opacity="0.65" />
          {detail && <Palm x={58} base={170} height={58} color={palette.near} flip={false} />}
          {detail && <Palm x={88} base={182} height={44} color={palette.near} flip />}
        </g>
      )}

      {scene === "mountain" && (
        <g>
          <Layer id={`m1-${uid}`} d={ridge(random, 118, 52, 7, true)} color={palette.far} />
          <rect width="400" height="240" fill={`url(#haze-${uid})`} />
          <Layer id={`m2-${uid}`} d={ridge(random, 160, 50, 9, true)} color={palette.mid} />
          <rect width="400" height="240" fill={`url(#haze-${uid})`} opacity="0.5" />
          <Layer id={`m3-${uid}`} d={ridge(random, 204, 30, 6, false)} color={palette.near} />
          {detail &&
            Array.from({ length: 11 }, (_, index) => {
              const x = 8 + index * 38 + random() * 16;
              const h = 18 + random() * 22;
              const base = 222 + random() * 10;
              return (
                <path
                  key={index}
                  d={`M${x} ${base - h} L${x + 6} ${base - h * 0.55} L${x + 3.5} ${base - h * 0.55} L${x + 9} ${base} L${x - 9} ${base} L${x - 3.5} ${base - h * 0.55} L${x - 6} ${base - h * 0.55} Z`}
                  fill={shade(palette.near, -0.25)}
                />
              );
            })}
        </g>
      )}

      {scene === "city" && (
        <g>
          <Layer id={`c1-${uid}`} d={ridge(random, 150, 24, 6, false)} color={palette.far} opacity={0.8} />
          {(() => {
            const buildings: { x: number; w: number; h: number }[] = [];
            for (let x = -6; x < 400; ) {
              const w = 16 + random() * 26;
              buildings.push({ x, w, h: 40 + random() * 92 });
              x += w + 2;
            }
            return buildings.map((building, index) => (
              <g key={index}>
                <rect x={building.x} y={204 - building.h} width={building.w} height={building.h + 40} fill={palette.city} />
                {detail &&
                  Array.from({ length: Math.floor(building.h / 14) }, (_, row) =>
                    Array.from({ length: Math.max(1, Math.floor(building.w / 9)) }, (_, column) =>
                      random() > (night ? 0.45 : 0.72) ? (
                        <rect
                          key={`${row}-${column}`}
                          x={building.x + 3 + column * 8}
                          y={204 - building.h + 6 + row * 14}
                          width="3.5"
                          height="5"
                          rx="0.6"
                          fill={night || time === "dusk" ? "#ffd27a" : "#ffffff"}
                          opacity={night ? 0.9 : 0.45}
                        />
                      ) : null,
                    ),
                  )}
              </g>
            ));
          })()}
          <rect y="200" width="400" height="40" fill={palette.near} />
        </g>
      )}

      {scene === "fields" && (
        <g>
          <Layer id={`f1-${uid}`} d={ridge(random, 150, 22, 5, false)} color={palette.far} />
          <rect width="400" height="240" fill={`url(#haze-${uid})`} opacity="0.6" />
          <Layer id={`f2-${uid}`} d={ridge(random, 182, 26, 5, false)} color={palette.mid} />
          <Layer id={`f3-${uid}`} d={ridge(random, 214, 20, 4, false)} color={palette.near} />
          {detail && (
            <path d="M210 240 Q230 214 196 198 Q170 186 214 170" fill="none" stroke={palette.sand} strokeWidth="5" strokeLinecap="round" opacity="0.8" />
          )}
          {detail &&
            Array.from({ length: 5 }, (_, index) => {
              const x = 30 + index * 80 + random() * 30;
              const y = 186 + random() * 18;
              return (
                <g key={index}>
                  <rect x={x - 1.5} y={y} width="3" height="10" fill={palette.near} />
                  <circle cx={x} cy={y - 4} r={8 + random() * 4} fill={palette.near} />
                </g>
              );
            })}
        </g>
      )}
    </svg>
  );
}
