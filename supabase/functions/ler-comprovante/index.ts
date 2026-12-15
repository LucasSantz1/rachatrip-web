// Lê a foto de um cupom ou nota fiscal e devolve descrição, total, data e
// categoria. Usa a API da Anthropic; a chave fica no segredo
// ANTHROPIC_API_KEY do projeto (nunca no app).
//
// Implantação: supabase functions deploy ler-comprovante --no-verify-jwt
// (a função confere o login sozinha: só membros de alguma viagem usam).
// Segredo:     supabase secrets set ANTHROPIC_API_KEY=...
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const MODEL = Deno.env.get("ANTHROPIC_MODEL") ?? "claude-haiku-5-5";
const CATEGORIES = ["lodging", "food", "transport", "activity", "shopping", "other"];
const MAX_BASE64 = 7_000_000; // ~5 MB de imagem

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const PROMPT = `Você recebe a foto de um cupom fiscal, nota fiscal ou recibo do Brasil.
Responda só com um objeto JSON, sem texto antes ou depois, com estas chaves:
- "description": nome curto do estabelecimento ou do que foi comprado (até 60 caracteres)
- "total": valor total pago, em reais, como número com ponto decimal (ex.: 123.45)
- "date": data da compra no formato AAAA-MM-DD, ou null
- "category": uma de ${CATEGORIES.join(", ")} (hospedagem, alimentação, transporte, passeios, compras, outros)
Se não conseguir ler um campo, use null.`;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Use POST." }, 405);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return reply({ error: "A leitura com IA ainda não foi configurada no Supabase." }, 503);

  // Só quem participa de alguma viagem usa a leitura, com limite por dia
  // (o acesso por link cria usuários anônimos; a IA é paga por uso).
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const quota = await supabase.rpc("consume_ai_quota");
  if (quota.error) {
    const message = quota.error.code === "P0429" ? quota.error.message : "Entre numa viagem para usar a leitura de cupons.";
    return reply({ error: message }, quota.error.code === "P0429" ? 429 : 403);
  }

  let image: string;
  let mimeType: string;
  try {
    ({ image, mimeType } = await request.json());
  } catch {
    return reply({ error: "Envie a imagem em JSON." }, 400);
  }
  if (typeof image !== "string" || !image || image.length > MAX_BASE64) {
    return reply({ error: "Imagem ausente ou grande demais." }, 413);
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
    return reply({ error: "Envie uma foto em JPEG, PNG ou WebP." }, 415);
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mimeType, data: image } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    console.error("anthropic", response.status, await response.text());
    return reply({ error: "Não consegui ler o cupom agora. Tente de novo ou preencha à mão." }, 502);
  }

  const data = await response.json();
  const text: string = data.content?.find((part: { type: string }) => part.type === "text")?.text ?? "";
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return reply({ error: "Não encontrei os dados no cupom." }, 422);

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(json);
  } catch {
    return reply({ error: "Não encontrei os dados no cupom." }, 422);
  }
  const total = typeof parsed.total === "number" ? parsed.total : Number(String(parsed.total ?? "").replace(",", "."));
  const date = typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : undefined;
  return reply({
    description: typeof parsed.description === "string" ? parsed.description.slice(0, 100) : undefined,
    amount: Number.isFinite(total) && total > 0 && total < 1e9 ? Math.round(total * 100) : undefined,
    date,
    category: CATEGORIES.includes(String(parsed.category)) ? parsed.category : undefined,
  });
});
