"use client";

// Resumo final da viagem em imagem (1080 × 1350, o formato de post), para
// mandar no grupo. Desenhado no canvas do próprio navegador: nada sai do aparelho.
import type { Summary, Transfer } from "./finance.ts";
import { brl, firstName, initials, signed, tripDates } from "./format.ts";
import type { Participant, Trip } from "./types.ts";

const W = 1080;
const H = 1350;
const PAD = 72;

const avatarColors = ["#0c9a58", "#0a67f0", "#f2711c", "#8a3fd6", "#de2a5c", "#1592b4"];

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export async function closingImage(trip: Trip, report: Summary<Participant>, transfers: Transfer[], headcount: number) {
  await document.fonts?.ready;
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Fundo: verde-noite da marca com brilho.
  const background = ctx.createLinearGradient(0, 0, W, H);
  background.addColorStop(0, "#0b1f17");
  background.addColorStop(1, "#14563a");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, 120, 0, W * 0.85, 120, 600);
  glow.addColorStop(0, "rgba(47,179,111,0.35)");
  glow.addColorStop(1, "rgba(47,179,111,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Marca
  roundRect(ctx, PAD, PAD, 64, 64, 18);
  ctx.fillStyle = "#1f9a5f";
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = font(700, 38);
  ctx.textBaseline = "middle";
  ctx.fillText("✈", PAD + 14, PAD + 34);
  ctx.font = font(700, 36);
  ctx.fillText("RachaTrip", PAD + 84, PAD + 32);

  // Título
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = font(600, 28);
  ctx.fillText("FECHAMENTO DA VIAGEM", PAD, 236);
  ctx.fillStyle = "#fff";
  ctx.font = font(800, 76);
  ctx.fillText(fit(ctx, trip.name, W - PAD * 2), PAD, 318);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.font = font(500, 32);
  ctx.fillText(fit(ctx, [trip.destination, tripDates(trip)].filter(Boolean).join(" · ") || " ", W - PAD * 2), PAD, 368);

  // Totais
  const boxY = 412;
  const boxW = (W - PAD * 2 - 24) / 2;
  for (const [index, [label, value]] of [
    ["Total", brl(report.total)],
    ["Por pessoa", headcount ? brl(Math.round(report.total / headcount)) : "—"],
  ].entries()) {
    const x = PAD + index * (boxW + 24);
    roundRect(ctx, x, boxY, boxW, 132, 28);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = font(600, 26);
    ctx.fillText(label, x + 32, boxY + 48);
    ctx.fillStyle = "#fff";
    ctx.font = font(800, 50);
    ctx.fillText(fit(ctx, value, boxW - 64), x + 32, boxY + 106);
  }

  // Saldos
  let y = boxY + 196;
  ctx.fillStyle = "#fff";
  ctx.font = font(700, 34);
  ctx.fillText("Saldos", PAD, y);
  y += 28;
  const people = report.people.slice(0, 6);
  for (const person of people) {
    y += 64;
    const color = person.kind === "fund" ? "#f5a623" : avatarColors[Math.abs(person.color) % avatarColors.length];
    ctx.beginPath();
    ctx.arc(PAD + 26, y - 12, 26, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = font(700, 20);
    ctx.textAlign = "center";
    ctx.fillText(person.kind === "fund" ? "$" : initials(person.name), PAD + 26, y - 5);
    ctx.textAlign = "left";
    ctx.font = font(600, 32);
    ctx.fillText(fit(ctx, person.name, 560), PAD + 72, y);
    ctx.textAlign = "right";
    ctx.fillStyle = person.balance > 0 ? "#6ff0a7" : person.balance < 0 ? "#ff9a9a" : "rgba(255,255,255,0.75)";
    ctx.font = font(700, 32);
    ctx.fillText(person.balance ? signed(person.balance) : "em dia", W - PAD, y);
    ctx.textAlign = "left";
  }
  if (report.people.length > people.length) {
    y += 48;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = font(500, 26);
    ctx.fillText(`+ ${report.people.length - people.length} pessoas`, PAD + 72, y);
  }

  // Transferências
  y += 84;
  ctx.fillStyle = "#fff";
  ctx.font = font(700, 34);
  ctx.fillText(transfers.length ? "Para acertar" : "Contas acertadas ✓", PAD, y);
  const names = new Map(trip.participants.map((person) => [person.id, person.kind === "fund" ? "Caixinha" : firstName(person.name)]));
  const space = Math.max(0, Math.floor((H - 120 - y) / 56));
  for (const transfer of transfers.slice(0, space)) {
    y += 56;
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = font(500, 30);
    ctx.fillText(fit(ctx, `${names.get(transfer.from)} paga ${names.get(transfer.to)}`, 640), PAD, y);
    ctx.textAlign = "right";
    ctx.font = font(700, 30);
    ctx.fillText(brl(transfer.cents), W - PAD, y);
    ctx.textAlign = "left";
  }

  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = font(500, 24);
  ctx.fillText("Feito com o RachaTrip", PAD, H - PAD + 10);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("Não consegui gerar a imagem."))), "image/png"),
  );
  const safe = trip.name.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "viagem";
  return new File([blob], `fechamento-${safe}.png`, { type: "image/png" });
}

/** Compartilha (celular) ou baixa (computador) a imagem. */
export async function shareOrDownload(file: File, title: string) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
