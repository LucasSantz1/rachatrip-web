// Gera out/sw.js depois do `next build`: lista todos os arquivos da
// exportação estática para o service worker guardar no aparelho. Assim o
// PWA abre e funciona sem internet. A versão muda sempre que algum arquivo
// muda, e o app oferece "Atualizar" quando há versão nova.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve(process.argv[2] ?? "out");
const SKIP = [/\.map$/, /^sw\.js$/, /^_headers$/, /^_redirects$/, /(^|\/)404(\.html|\/index\.html)$/, /(^|\/)_not-found\//];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)])),
  );
  return files.flat();
}

const files = (await walk(OUT))
  .map((file) => path.relative(OUT, file).split(path.sep).join("/"))
  .filter((file) => !SKIP.some((rule) => rule.test(file)))
  .sort();

const hash = createHash("sha256");
for (const file of files) {
  hash.update(file);
  hash.update(await readFile(path.join(OUT, file)));
}
const version = hash.digest("hex").slice(0, 12);

// index.html vira a URL da pasta ("/despesas/index.html" → "/despesas/").
const urls = files.map((file) => "/" + file.replace(/(^|\/)index\.html$/, "$1"));
const template = await readFile(new URL("./sw-template.js", import.meta.url), "utf8");
const source = template.replace("__VERSION__", version).replace("__PRECACHE__", JSON.stringify(urls));
await writeFile(path.join(OUT, "sw.js"), source);
console.log(`sw.js: ${urls.length} arquivos, versão ${version}`);
