"use client";

import { Camera, FileText, LoaderCircle, Paperclip, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { signedFileUrl } from "@/lib/cloud";
import { prepareReceipt, readFile, saveFile } from "@/lib/files";
import { addAttachment, newId, removeAttachment } from "@/lib/trip-actions";
import { commit, getState } from "@/lib/trip-store";
import type { Attachment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useRachaTrip } from "../provider";

export interface DraftReceipt {
  id: string;
  blob: Blob;
  mimeType: string;
  extension: string;
  url: string;
}

/** Abre um comprovante: cópia do aparelho, se houver; senão, link temporário do Supabase. */
export async function openAttachment(attachment: Attachment) {
  const popup = window.open("", "_blank");
  try {
    const local = await readFile(attachment.id);
    const url = local ? URL.createObjectURL(local) : await signedFileUrl(attachment.storagePath);
    if (popup) popup.location.href = url;
    else window.location.href = url;
  } catch (error) {
    popup?.close();
    toast.error((error as Error).message);
  }
}

function Thumb({ attachment }: { attachment: Attachment }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let created: string | undefined;
    if (attachment.mimeType.startsWith("image/")) {
      readFile(attachment.id).then((blob) => {
        if (blob) {
          created = URL.createObjectURL(blob);
          setUrl(created);
        }
      });
    }
    return () => {
      if (created) URL.revokeObjectURL(created);
    };
  }, [attachment]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="size-full object-cover" />
  ) : attachment.mimeType === "application/pdf" ? (
    <FileText className="size-6 text-label-2" />
  ) : (
    <Paperclip className="size-6 text-label-2" />
  );
}

/** Comprovantes de uma despesa ou de um pagamento, com fotos novas ainda não salvas. */
export function ReceiptsField({
  existing,
  drafts,
  setDrafts,
  removed,
  setRemoved,
  readOnly,
}: {
  existing: Attachment[];
  drafts: DraftReceipt[];
  setDrafts: (update: (current: DraftReceipt[]) => DraftReceipt[]) => void;
  removed: string[];
  setRemoved: (update: (current: string[]) => string[]) => void;
  readOnly?: boolean;
}) {
  const { canEdit } = useRachaTrip();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const shown = existing.filter((attachment) => !removed.includes(attachment.id));

  const choose = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of [...files].slice(0, 4)) {
        const prepared = await prepareReceipt(file);
        setDrafts((current) => [...current, { id: newId(), ...prepared, url: URL.createObjectURL(prepared.blob) }]);
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  if (readOnly && !shown.length) return null;

  return (
    <div className="grid gap-1.5">
      <span className="px-4 text-footnote font-semibold text-label-2">Comprovantes e notas fiscais</span>
      <div className="flex flex-wrap gap-2">
        {shown.map((attachment) => (
          <div key={attachment.id} className="relative">
            <button
              type="button"
              onClick={() => openAttachment(attachment)}
              className="surface grid size-20 place-items-center overflow-hidden rounded-xl"
              aria-label="Abrir comprovante"
            >
              <Thumb attachment={attachment} />
            </button>
            {attachment.pendingUpload && (
              <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 text-[0.625rem] font-semibold text-white">no aparelho</span>
            )}
            {!readOnly && canEdit(attachment) && (
              <button
                type="button"
                onClick={() => setRemoved((current) => [...current, attachment.id])}
                className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-label text-grouped shadow"
                aria-label="Remover comprovante"
              >
                <X className="size-3.5" strokeWidth={3} />
              </button>
            )}
          </div>
        ))}
        {drafts.map((draft) => (
          <div key={draft.id} className="relative">
            <span className="surface grid size-20 place-items-center overflow-hidden rounded-xl">
              {draft.mimeType.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.url} alt="" className="size-full object-cover" />
              ) : (
                <FileText className="size-6 text-label-2" />
              )}
            </span>
            <button
              type="button"
              onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))}
              className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-label text-grouped shadow"
              aria-label="Remover comprovante"
            >
              <X className="size-3.5" strokeWidth={3} />
            </button>
          </div>
        ))}
        {!readOnly && (
          <label
            className={cn(
              "pressable grid size-20 cursor-pointer place-items-center rounded-xl border-[1.5px] border-dashed border-label-4 text-tint-text hover:bg-fill-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tint",
              busy && "pointer-events-none opacity-60",
            )}
          >
            <input
              ref={input}
              type="file"
              accept="image/*,application/pdf"
              multiple
              className="sr-only"
              onChange={(event) => choose(event.target.files)}
            />
            <span className="grid justify-items-center gap-1 text-caption2 font-semibold">
              {busy ? <LoaderCircle className="size-5 animate-spin" /> : <Camera className="size-5" />}
              Adicionar
            </span>
          </label>
        )}
      </div>
      {!readOnly && <p className="px-4 text-footnote text-label-2">Foto ou PDF. O administrador vê todos; os outros participantes não.</p>}
    </div>
  );
}

/** Grava as fotos novas e as remoções depois que a despesa ou o pagamento foi salvo. */
export async function persistReceipts(owner: { expenseId?: string; paymentId?: string }, drafts: DraftReceipt[], removed: string[]) {
  for (const draft of drafts) {
    await saveFile(draft.id, draft.blob);
    const result = addAttachment(getState(), { id: draft.id, ...owner, mimeType: draft.mimeType, sizeBytes: draft.blob.size }, draft.extension);
    if (result.state) commit(result.state);
    URL.revokeObjectURL(draft.url);
  }
  for (const id of removed) {
    const result = removeAttachment(getState(), id);
    if (result.state) commit(result.state);
  }
}
