/* Service worker do RachaTrip (gerado por scripts/build-sw.mjs). */
const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CACHE = `rachatrip-${VERSION}`;
const RUNTIME = "rachatrip-runtime";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Baixa em lotes para não estourar conexões em celulares fracos.
      for (let index = 0; index < PRECACHE.length; index += 12) {
        await cache.addAll(PRECACHE.slice(index, index + 12).map((url) => new Request(url, { cache: "reload" })));
      }
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("rachatrip-") && key !== CACHE && key !== RUNTIME) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

const PAGES = new Set(PRECACHE.filter((url) => url.endsWith("/")));

/**
 * "/app/despesas" → "/app/despesas/". Endereços antigos ("/despesas/") vão
 * para o mesmo lugar dentro de /app/; o resto do app cai na visão geral.
 */
function pageFor(url) {
  const pathname = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  if (PAGES.has(pathname)) return pathname;
  if (PAGES.has(`/app${pathname}`)) return `/app${pathname}`;
  return pathname.startsWith("/app/") ? "/app/" : "/";
}

async function fromCache(request, options) {
  const precached = await caches.open(CACHE).then((cache) => cache.match(request, options));
  return precached ?? caches.open(RUNTIME).then((cache) => cache.match(request, options));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Supabase, cotações e qualquer outro domínio passam direto.
  if (url.origin !== self.location.origin) return;

  // Páginas: rede primeiro (até 3,5 s), depois a cópia guardada.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const response = await fetch(request, { signal: controller.signal });
          clearTimeout(timer);
          if (response.ok) return response;
          throw new Error(String(response.status));
        } catch {
          return (await fromCache(pageFor(url))) ?? (await fromCache("/")) ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Arquivos com hash no nome nunca mudam: cache primeiro.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cached = await fromCache(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) (await caches.open(RUNTIME)).put(request, response.clone());
        return response;
      })(),
    );
    return;
  }

  // Dados da navegação (RSC, ?_rsc=…) e demais arquivos: rede, com a cópia guardada sem internet.
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.ok && !url.searchParams.has("_rsc")) (await caches.open(RUNTIME)).put(request, response.clone());
        return response;
      } catch {
        const cached = (await fromCache(request)) ?? (await fromCache(request, { ignoreSearch: true }));
        return cached ?? Response.error();
      }
    })(),
  );
});

// Notificações push: mostra o aviso e, no toque, abre a tela certa.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "RachaTrip", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag,
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/app/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(url).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
