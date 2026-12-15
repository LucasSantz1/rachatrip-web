"use client";

import { useState } from "react";

const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");

/**
 * Barras por dia (últimos 30 dias) de uma só medida. Uma série, uma cor, sem
 * legenda; passar o dedo ou o mouse mostra o dia e o valor; a tabela fica
 * logo abaixo para quem não enxerga o gráfico.
 */
export function DailyBars({ title, data, unit }: { title: string; data: { day: string; value: number }[]; unit: [string, string] }) {
  const [hover, setHover] = useState<number>();
  const width = 320;
  const height = 120;
  const top = 18;
  const bottom = 100;
  const max = Math.max(1, ...data.map((item) => item.value));
  const step = width / data.length;
  const bar = Math.max(2, step - 2);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const shown = hover === undefined ? null : data.at(hover);
  const label = (value: number) => `${value} ${value === 1 ? unit[0] : unit[1]}`;

  return (
    <figure className="surface grid gap-2 rounded-2xl p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-subhead font-semibold">{title}</span>
        <span className="text-footnote text-label-2" aria-live="polite">
          {shown ? `${dayLabel(shown.day)} · ${label(shown.value)}` : `${label(total)} em 30 dias`}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`${title}: ${label(total)} em 30 dias`} onMouseLeave={() => setHover(undefined)}>
        <line x1="0" x2={width} y1={bottom} y2={bottom} stroke="var(--separator)" />
        <line x1="0" x2={width} y1={top} y2={top} stroke="var(--separator)" strokeDasharray="2 4" />
        {data.map((item, index) => {
          const h = (item.value / max) * (bottom - top);
          const x = index * step + 1;
          return (
            <g key={item.day} onMouseEnter={() => setHover(index)} onTouchStart={() => setHover(index)}>
              <rect x={index * step} y={top} width={step} height={bottom - top + 20} fill="transparent" />
              {item.value > 0 && (
                <path
                  d={`M${x} ${bottom} V${bottom - h + Math.min(2, h)} Q${x} ${bottom - h} ${x + Math.min(2, bar / 2)} ${bottom - h} H${x + bar - Math.min(2, bar / 2)} Q${x + bar} ${bottom - h} ${x + bar} ${bottom - h + Math.min(2, h)} V${bottom} Z`}
                  fill="var(--tint)"
                  opacity={hover === undefined || hover === index ? 1 : 0.45}
                />
              )}
            </g>
          );
        })}
        <text x="0" y={height - 4} fontSize="9" fill="var(--label-2)">
          {data.length ? dayLabel(data[0].day) : ""}
        </text>
        <text x={width} y={height - 4} fontSize="9" fill="var(--label-2)" textAnchor="end">
          {data.length ? dayLabel(data[data.length - 1].day) : ""}
        </text>
        <text x="0" y={top - 6} fontSize="9" fill="var(--label-2)">
          máx. {max}
        </text>
      </svg>
      <details className="text-footnote text-label-2">
        <summary className="cursor-pointer">Ver em tabela</summary>
        <table className="mt-2 w-full">
          <tbody>
            {data
              .filter((item) => item.value > 0)
              .map((item) => (
                <tr key={item.day} className="border-t border-separator">
                  <td className="py-1">{dayLabel(item.day)}</td>
                  <td className="money py-1 text-right text-label">{item.value}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
