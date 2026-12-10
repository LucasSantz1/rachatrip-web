# RachaTrip Web — versão Next.js

Versão do RachaTrip em Next.js 16, React 19 e TypeScript, com Tailwind CSS 4 e componentes shadcn/ui. O app é local-first: tudo fica salvo no aparelho (chave `rachatrip.web.v1`, a mesma da versão em `../dist`) e funciona sem internet como PWA. Viagens compartilhadas sincronizam com o Supabase quando há conexão. O build gera um site estático na pasta `out/`.

## Requisitos

- Node.js 24 LTS (funciona a partir do 22.18) com npm
- Git

## Comandos (PowerShell, dentro de `web/`)

```powershell
npm install        # instala as dependências
npm run dev        # http://localhost:3000
npm test           # testes de cálculo e de paridade com a versão original
npm run typecheck  # verificação de tipos
npm run lint       # ESLint
npm run build      # gera o site estático em out/ e o service worker (out/sw.js)
npm run preview    # serve out/ localmente
npm run deploy     # build + publica no Cloudflare (precisa de `npx wrangler login`)
npm run icons      # refaz os ícones PNG do PWA
```

`npm test` usa o executor de testes do próprio Node e roda os arquivos `.ts` direto, sem compilar.

## O que foi migrado

| Versão original (`dist/`) | Versão Next.js (`web/`) |
| --- | --- |
| `finance.mjs` | `src/lib/finance.ts`, com a mesma lógica e tipos |
| `demo.mjs` | `src/lib/demo.ts` (demonstração de Florianópolis) |
| `settlement-worker.mjs` | `src/lib/settlement-worker.ts` (Web Worker acima de 12 saldos ativos) |
| `app.mjs` (estado e formulários) | `src/lib/trip-store.ts`, `src/lib/trip-actions.ts`, `src/components/rachatrip/editors/` |
| `app.mjs` (exportação) | `src/lib/csv.ts`, com o mesmo layout: `;`, vírgula decimal e UTF-8 com BOM |
| `app.mjs` (telas) | `src/app/*` e `src/components/rachatrip/*` |

As quatro seções viraram rotas: `/` (visão geral), `/despesas/`, `/pessoas/` e `/acertos/`. Depois vieram `/fechamento/` (resumo final para imprimir ou mandar no grupo) e `/entrar/` (abre o link pessoal ou o convite de administrador).

## Como a paridade foi conferida

- `tests/finance.test.ts` traz os testes originais para a versão TypeScript.
- `tests/parity.test.ts` compara as duas implementações: a demonstração, 5.000 valores digitados e 1.500 viagens aleatórias. Rateios, saldos, categorias e transferências precisam ser idênticos, na mesma ordem.
- No navegador, a demonstração de Florianópolis mostra os mesmos saldos (+R$ 422,89, −R$ 38,61, −R$ 203,69, −R$ 180,59) e as mesmas 3 transferências. O CSV exportado é idêntico byte a byte ao da versão original.

O teste de paridade importa `../dist/finance.mjs`. Quando a versão antiga for removida, apague `tests/parity.test.ts` junto.

## Dados no navegador

O estado é lido do `localStorage` só no cliente, depois da montagem (`useSyncExternalStore` com snapshot nulo no servidor). Enquanto isso, o HTML estático mostra a tela de abertura.

O `localStorage` é ligado à origem do site (protocolo, domínio e porta). Se a versão Next.js for publicada em outro endereço, as viagens salvas na versão atual não aparecem lá: será preciso uma migração de dados, porque o app ainda não importa viagens. Publicada no mesmo endereço, ela lê os dados existentes sem mudança.

## Design

A interface segue o Human Interface Guidelines da Apple:

- **Liquid Glass só na camada funcional.** Barra lateral, barra de abas, barras de ferramentas e botões flutuantes usam vidro (classes `.glass`, `.glass-clear` e `.glass-tinted` em `globals.css`). Listas e cartões ficam em superfícies sólidas.
- **Cores semânticas** de fundo, rótulo, separador e preenchimento, com modo claro e escuro automáticos. Os rótulos secundários são um pouco mais escuros que os da Apple para atingir contraste 4,5:1.
- **Verde da marca como cor de destaque**, reservado à ação principal de cada tela.
- **Estilos de texto do iOS** (`text-large-title`, `text-body`, `text-footnote`…). Em aparelhos Apple a fonte é a SF Pro do sistema. Nos demais entra a Inter, com eixo de tamanho óptico.
- **Padrões de apps da Apple:** listas agrupadas, extrato por dia (Apple Card), barra segmentada de categorias (Armazenamento do iPhone), ícones em quadrados coloridos (Ajustes), folhas com botões circulares no celular e alertas no estilo do iOS.
- **Elementos figurativos:** capa com foto na demonstração e cartões-postais ilustrados para as demais viagens (praia, serra, cidade ou campo, conforme o nome e o destino), monogramas em gradiente e um diagrama do acerto com fitas proporcionais aos valores.
- Respeita `prefers-reduced-motion`, `prefers-reduced-transparency` e `prefers-contrast`.

## Compartilhamento, nuvem e offline

| Peça | Onde |
| --- | --- |
| Banco, regras de acesso (RLS), links assinados e histórico | `../supabase/migrations/` |
| Leitura de cupom com IA (Edge Function) | `../supabase/functions/ler-comprovante/` |
| Fila offline, envio e recebimento de alterações | `src/lib/sync/engine.ts`, `src/lib/cloud.ts` |
| Conversão entre o app e as tabelas | `src/lib/sync/rows.ts` |
| Comprovantes guardados no aparelho até subir | `src/lib/files.ts` (IndexedDB) |
| Service worker do PWA | `scripts/build-sw.mjs` e `scripts/sw-template.js` |

**Papéis.** Quem cria e compartilha a viagem é o dono (entra com e-mail, sem senha: recebe um código). Ele pode convidar outros administradores. Cada participante recebe um link só dele (`/entrar/#p.…`) e entra sem conta, como usuário anônimo do Supabase. O participante vê tudo, lança despesas do grupo, edita só o que ele lançou, cadastra a própria chave Pix e registra pagamentos feitos ou recebidos por ele. O pagamento fica pendente até quem recebeu (ou um administrador) confirmar. Gerar um link novo desativa o anterior.

**Sem internet.** Cada alteração entra numa fila no aparelho (`rachatrip.outbox.v1`). Quando a conexão volta, o app envia a fila e baixa o que os outros mudaram (o mais recente vence, por `edited_at`). O selo de nuvem na barra de cima mostra o estado. Toque nele para forçar a atualização. Alterações que o servidor recusar aparecem em Conta e sincronização.

**Configuração.** A URL do Supabase e a chave pública ficam em `.env.production` e `.env.development` (`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). São públicas por natureza: a segurança vem das regras RLS. Sem essas variáveis, o app funciona só no aparelho.

No painel do Supabase:

1. Authentication → Sign In / Providers: ligue **Allow anonymous sign-ins** (links sem conta).
2. Authentication → Emails → Magic Link: inclua `{{ .Token }}` no texto, para o e-mail trazer o código de 6 dígitos.
3. Authentication → URL Configuration: em Site URL, coloque o endereço do site publicado.
4. Leitura de cupom (opcional): Edge Functions → Secrets → `ANTHROPIC_API_KEY`. Sem a chave, o botão avisa que a leitura não está configurada e a foto fica como comprovante.

### Testes da nuvem

`tests/database.test.ts` roda as migrações num Postgres em WebAssembly (PGlite) e confere as regras de acesso. `tests/sync.test.ts` testa a fila offline de ponta a ponta contra esse banco. `tests/features.test.ts` cobre rateio por valor, porcentagem e peso, pagamentos, caixinha, moedas, orçamento e o Pix copia e cola.

## Publicar no Cloudflare (grátis)

`wrangler.jsonc` publica a pasta `out/` como site estático num Worker. Pelo painel (Workers & Pages → Create → Import a repository):

- Branch de produção: `migracao-nextjs` (ou `main`, depois do merge)
- Root directory: `web`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- O nome do Worker precisa ser `rachatrip-web`, igual ao `wrangler.jsonc`.

As variáveis `NEXT_PUBLIC_*` entram no build pelos arquivos `.env.*` do repositório, então não precisam ir em "Variables and secrets" do Worker. Domínio próprio: Settings → Domains & Routes → Add → Custom domain. Para `.com.br`, registre no Registro.br e aponte os servidores DNS para o Cloudflare. Depois de trocar o domínio, atualize a Site URL no Supabase.
