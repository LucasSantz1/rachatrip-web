"use client";

import { MessageCircle, ReceiptText } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brl, firstName } from "@/lib/format";
import { normalizePixKey, pixKeyLabel, pixPayload } from "@/lib/pix";
import { setPixKey } from "@/lib/trip-actions";
import { useRachaTrip } from "../provider";
import { Field, groupInputClass, Sheet } from "../sheet";
import { CopyButton, PersonMark, useSheetState } from "./shared";

/** Pix copia e cola e QR Code para uma transferência do acerto. */
export function PixSheet({ fromId, toId, cents }: { fromId: string; toId: string; cents: number }) {
  const { state, trip, apply, openEditor, isAdmin, me } = useRachaTrip();
  const sheet = useSheetState();
  const from = trip.participants.find((person) => person.id === fromId);
  const to = trip.participants.find((person) => person.id === toId);
  const [svg, setSvg] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const canSetKey = isAdmin || me?.id === toId;

  let payload = "";
  try {
    if (to?.pixKey) payload = pixPayload({ key: to.pixKey, name: to.name, cents, description: trip.name.slice(0, 40) });
  } catch {
    payload = "";
  }

  useEffect(() => {
    if (!payload) return;
    QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then(setSvg);
  }, [payload]);

  if (!from || !to) return null;
  const key = to.pixKey ? normalizePixKey(to.pixKey) : null;
  const reminder = `Oi, ${firstName(from.name)}! Pelo RachaTrip, falta acertar ${brl(cents)} da viagem “${trip.name}” comigo.${payload ? `\n\nPix copia e cola:\n${payload}` : ""}`;

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title={`Pagar ${firstName(to.name)}`}
      description={`${firstName(from.name)} → ${firstName(to.name)} · ${brl(cents)}`}
      submitLabel="Salvar chave"
      readOnly={Boolean(payload) || !canSetKey}
      onSubmit={() => {
        const error = apply(setPixKey(state, to.id, keyInput), "Chave Pix salva.");
        if (error) sheet.setError(error);
      }}
      error={sheet.error}
    >
      <div className="flex items-center justify-center gap-3">
        <PersonMark person={from} size="lg" />
        <span className="money rounded-full bg-tint-soft px-3 py-1 font-rounded text-headline font-bold text-tint-text">{brl(cents)}</span>
        <PersonMark person={to} size="lg" />
      </div>

      {payload ? (
        <>
          <div className="mx-auto grid w-full max-w-64 place-items-center rounded-3xl bg-white p-4 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.3)]">
            {svg ? (
              <div className="w-full [&>svg]:h-auto [&>svg]:w-full" aria-label="QR Code do Pix" role="img" dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
              <div className="aspect-square w-full animate-pulse rounded-xl bg-fill-4" />
            )}
          </div>
          <div className="grid gap-1.5">
            <span className="px-4 text-footnote font-semibold text-label-2">Pix copia e cola</span>
            <div className="surface rounded-2xl p-3">
              <p className="line-clamp-3 font-mono text-caption1 break-all text-label-2">{payload}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton text={payload} label="Copiar código" message="Código Pix copiado." />
                <CopyButton text={to.pixKey!} label={`Copiar ${key ? pixKeyLabel[key.type] : "chave"}`} message="Chave copiada." />
              </div>
            </div>
            <p className="px-4 text-footnote text-label-2">
              Abra o app do banco, escolha Pix copia e cola ou ler QR Code e confira o nome de {to.name} antes de pagar.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="soft" onClick={() => openEditor({ kind: "payment", fromId, toId, cents })}>
              <ReceiptText />
              Já paguei: registrar
            </Button>
            <Button asChild variant="secondary">
              <a href={`https://wa.me/?text=${encodeURIComponent(reminder)}`} target="_blank" rel="noreferrer">
                <MessageCircle />
                Lembrar pelo WhatsApp
              </a>
            </Button>
          </div>
        </>
      ) : canSetKey ? (
        <Field
          label={`Chave Pix de ${firstName(to.name)}`}
          htmlFor="pix-key"
          hint="CPF, celular, e-mail ou chave aleatória. Quem vai pagar vê essa chave."
        >
          <Input
            id="pix-key"
            value={keyInput}
            onChange={(event) => setKeyInput(event.target.value)}
            placeholder="Ex.: ana@email.com"
            autoFocus
            className={groupInputClass}
          />
        </Field>
      ) : (
        <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">
          {firstName(to.name)} ainda não cadastrou a chave Pix. Peça para {firstName(to.name)} abrir o próprio link e adicionar a chave.
        </p>
      )}
    </Sheet>
  );
}
