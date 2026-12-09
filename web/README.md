# RachaTrip Web — versão Next.js

Versão do RachaTrip em Next.js 16, React 19 e TypeScript, com Tailwind CSS 4 e componentes shadcn/ui. Nesta etapa os dados continuam no navegador, com a mesma chave `rachatrip.web.v1` da versão em `../dist`. O build gera um site estático na pasta `out/`.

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
npm run build      # gera o site estático em out/
npm run preview    # serve out/ localmente
```

`npm test` usa o executor de testes do próprio Node e roda os arquivos `.ts` direto, sem compilar.

## O que foi migrado

| Versão original (`dist/`) | Versão Next.js (`web/`) |
| --- | --- |
| `finance.mjs` | `src/lib/finance.ts`, com a mesma lógica e tipos |
| `demo.mjs` | `src/lib/demo.ts` (demonstração de Florianópolis) |
| `settlement-worker.mjs` | `src/lib/settlement-worker.ts` (Web Worker acima de 12 saldos ativos) |
| `app.mjs` (estado e formulários) | `src/lib/trip-store.ts`, `src/lib/trip-actions.ts`, `src/components/rachatrip/editors.tsx` |
| `app.mjs` (exportação) | `src/lib/csv.ts`, com o mesmo layout: `;`, vírgula decimal e UTF-8 com BOM |
| `app.mjs` (telas) | `src/app/*` e `src/components/rachatrip/*` |

As quatro seções viraram rotas: `/` (visão geral), `/despesas/`, `/pessoas/` e `/acertos/`.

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

## Próximos passos

Django e MySQL entram quando as viagens precisarem ser compartilhadas entre contas e dispositivos. As funções em `src/lib/trip-actions.ts` são puras (recebem o estado e devolvem o próximo), o que facilita trocar o `localStorage` por chamadas à API.
