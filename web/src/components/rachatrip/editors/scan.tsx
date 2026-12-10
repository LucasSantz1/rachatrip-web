"use client";

import { LoaderCircle, ScanText } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useCloud } from "@/lib/cloud";
import { prepareReceipt } from "@/lib/files";
import { getSupabase } from "@/lib/supabase";
import { newId } from "@/lib/trip-actions";
import type { CategoryKey } from "@/lib/types";
import type { DraftReceipt } from "./receipts";

export interface ScanResult {
  description?: string;
  /** Total em centavos. */
  amount?: number;
  date?: string;
  category?: CategoryKey;
}

async function toBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

/**
 * Fotografa o cupom ou a nota fiscal e preenche valor, data, descrição e
 * categoria com IA (Edge Function "ler-comprovante" no Supabase). A foto
 * também fica como comprovante da despesa.
 */
export function ReceiptScanButton({ onResult, onFile }: { onResult: (result: ScanResult) => void; onFile: (draft: DraftReceipt) => void }) {
  const cloud = useCloud();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (!cloud.enabled || !cloud.user) return null;

  const scan = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const prepared = await prepareReceipt(file);
      onFile({ id: newId(), ...prepared, url: URL.createObjectURL(prepared.blob) });
      if (!navigator.onLine) {
        toast("Sem internet: a foto ficou como comprovante. Preencha os dados à mão.");
        return;
      }
      const supabase = getSupabase()!;
      const { data, error } = await supabase.functions.invoke<ScanResult & { error?: string }>("ler-comprovante", {
        body: { image: await toBase64(prepared.blob), mimeType: prepared.mimeType },
      });
      if (error || !data || data.error) {
        throw new Error(data?.error ?? "A leitura com IA não está disponível agora. A foto ficou como comprovante.");
      }
      onResult(data);
      toast.success("Cupom lido. Confira os dados antes de salvar.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <label className="pressable flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-tint-soft text-subhead font-semibold text-tint-text has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tint">
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => scan(event.target.files?.[0])} />
      {busy ? <LoaderCircle className="size-5 animate-spin" /> : <ScanText className="size-5" />}
      {busy ? "Lendo o cupom…" : "Ler cupom com a câmera"}
    </label>
  );
}
