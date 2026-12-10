"use client";

import { createStore, del, get, set } from "idb-keyval";

// Comprovantes ficam no IndexedDB do aparelho: os que ainda não subiram
// (sem internet) e uma cópia dos que você enviou, para ver offline.
const store = typeof indexedDB === "undefined" ? undefined : createStore("rachatrip-files", "files");

export async function saveFile(id: string, file: Blob) {
  if (store) await set(id, file, store);
}

export async function readFile(id: string): Promise<Blob | undefined> {
  return store ? get<Blob>(id, store) : undefined;
}

export async function deleteFile(id: string) {
  if (store) await del(id, store);
}

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Prepara um comprovante para envio: fotos são reduzidas para no máximo
 * 1600 px e salvas em JPEG; PDFs passam como estão.
 */
export async function prepareReceipt(file: File): Promise<{ blob: Blob; mimeType: string; extension: string }> {
  if (file.type === "application/pdf") {
    if (file.size > MAX_UPLOAD_BYTES) throw new RangeError("O PDF passa de 10 MB.");
    return { blob: file, mimeType: file.type, extension: "pdf" };
  }
  if (!file.type.startsWith("image/")) throw new RangeError("Envie uma foto ou um PDF.");
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (blob) return { blob, mimeType: "image/jpeg", extension: "jpg" };
  } catch {
    // Formato que o navegador não decodifica (ex.: HEIC no Windows): envia o original, se aceito.
  }
  if (!ACCEPTED.includes(file.type)) throw new RangeError("Formato de imagem não suportado. Use JPEG, PNG ou WebP.");
  if (file.size > MAX_UPLOAD_BYTES) throw new RangeError("A imagem passa de 10 MB.");
  return { blob: file, mimeType: file.type, extension: file.type.split("/")[1].replace("jpeg", "jpg") };
}
