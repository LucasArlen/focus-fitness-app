// Focus Fitness — Service Worker
//
// Funciona sem internet (academia costuma ter sinal ruim):
// - a página e os arquivos do app ficam guardados no celular;
// - as telas do aluno (treino, desafio, ranking, avisos, histórico, perfil)
//   buscam na rede primeiro e, sem rede ou com rede lenta (> 4s), usam a
//   última resposta guardada, marcada com o cabeçalho X-Do-Cache.
// Nunca guarda rotas do admin nem ações (POST/PUT/DELETE).

const VERSAO = "focus-v2";
const CACHE_APP  = `${VERSAO}-app`;
const CACHE_API  = `${VERSAO}-api`;
const ESPERA_REDE_MS = 4000;

// telas do aluno que podem ser lidas sem internet
const API_OFFLINE = [
  /^\/api\/treino\/(hoje|amanha|ultimo|historico)$/,
  /^\/api\/treino\/\d+$/,
  /^\/api\/desafio\/hoje$/,
  /^\/api\/ranking\//,
  /^\/api\/avisos$/,
  /^\/api\/academia\/status$/,
  /^\/api\/treino\/hoje\/presencas$/,
  /^\/api\/aluno\/(perfil|frequencia|historico)$/,
  /^\/api\/reacao$/,
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE_APP).then(c => c.add("/")).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => !n.startsWith(VERSAO)).map(n => caches.delete(n))))
      .then(() => clients.claim())
  );
});

function marcarDoCache(resp) {
  const headers = new Headers(resp.headers);
  headers.set("X-Do-Cache", "1");
  return resp.blob().then(corpo => new Response(corpo, { status: resp.status, statusText: resp.statusText, headers }));
}

// Rede primeiro; sem rede (ou demorando) usa a cópia guardada.
async function redePrimeiro(req, cacheNome, chave = req) {
  const cache = await caches.open(cacheNome);
  const daRede = fetch(req).then(resp => {
    if (resp.ok) cache.put(chave, resp.clone());
    return resp;
  });
  daRede.catch(() => {});                            // se a cópia ganhar a corrida, a falha da rede é esperada
  const guardada = await cache.match(chave);
  if (!guardada) return daRede;                      // nada guardado: espera a rede
  const demorou = new Promise(ok => setTimeout(() => ok("demorou"), ESPERA_REDE_MS));
  try {
    const r = await Promise.race([daRede, demorou]);
    if (r !== "demorou" && r.status < 500) return r;   // servidor fora do ar (ex.: deploy): usa a cópia
  } catch { /* sem rede */ }
  return marcarDoCache(guardada.clone());
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // abrir o app (qualquer rota da SPA): página guardada se estiver sem rede
  if (req.mode === "navigate") {
    e.respondWith(redePrimeiro(req, CACHE_APP, "/"));
    return;
  }
  // arquivos com hash no nome (e fotos, que têm nome único) nunca mudam: o guardado serve
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/api/fotos/")) {
    e.respondWith(caches.open(CACHE_APP).then(async cache => {
      const guardado = await cache.match(req);
      if (guardado) return guardado;
      const resp = await fetch(req);
      if (resp.ok) cache.put(req, resp.clone());
      return resp;
    }));
    return;
  }
  if (API_OFFLINE.some(re => re.test(url.pathname))) {
    e.respondWith(redePrimeiro(req, CACHE_API));
  }
});

self.addEventListener("push", e => {
  let data = {};
  try { data = e.data?.json() ?? {}; } catch {}

  const title   = data.title ?? "Focus Fitness";
  const options = {
    body:      data.body ?? "",
    icon:      "/android/launchericon-192x192.png",   // logo da academia
    badge:     "/badge-96.png",                       // ícone da barra de status (Android): halter branco
    vibrate:   [120, 60, 120],
    tag:       data.tag ?? "notif",   // mesmo assunto substitui em vez de empilhar
    renotify:  true,
    timestamp: Date.now(),
    data:      { url: data.url || "/" },              // tela que abre ao tocar
  };
  if (data.image) options.image = data.image;          // foto do aviso (Android)
  if (Array.isArray(data.actions)) options.actions = data.actions.slice(0, 2);

  e.waitUntil(self.registration.showNotification(title, options));
});

// Tocar (ou num botão) abre o app na tela do assunto: treino, avisos, desafio.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || "/", self.location.origin).href;
  e.waitUntil((async () => {
    const janelas = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const aberta = janelas.find(w => w.url.startsWith(self.location.origin));
    if (aberta) {
      try { await aberta.navigate(destino); } catch { /* janela fora do controle do SW */ }
      return aberta.focus();
    }
    return clients.openWindow(destino);
  })());
});
