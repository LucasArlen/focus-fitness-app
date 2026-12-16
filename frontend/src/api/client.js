const BASE = "/api";

/** Disparado quando a sessão do aluno não pode ser recuperada (App volta ao onboarding). */
export const SESSAO_EXPIRADA = "aluno-sessao-expirada";

/** Disparado quando o login de admin expira ou foi derrubado (senha trocada em outro aparelho). */
export const ADMIN_SESSAO_EXPIRADA = "admin-sessao-expirada";

let reloginEmAndamento = null;

/**
 * Token do aluno inválido (expirou, chave trocada, banco resetado):
 * tenta entrar de novo em silêncio com o nome + convite salvos neste celular.
 * Só funciona se o nome ainda não foi reivindicado por outro celular, e não recria
 * o cadastro de quem o instrutor removeu.
 */
function reloginSilencioso() {
  if (reloginEmAndamento) return reloginEmAndamento;
  const nome   = localStorage.getItem("aluno_nome");
  const convite = localStorage.getItem("invite_code");
  if (!nome || !convite) return Promise.resolve(false);

  reloginEmAndamento = fetch(`${BASE}/aluno/cadastro`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nome, invite_code: convite, so_entrar: true }),
  })
    .then(async res => {
      // convite salvo não vale mais: descarta para a tela de entrada pedir o atual
      if (res.status === 403) localStorage.removeItem("invite_code");
      if (!res.ok) return false;
      const { access_token } = await res.json();
      localStorage.setItem("aluno_token", access_token);
      return true;
    })
    .catch(() => false)
    .finally(() => { reloginEmAndamento = null; });
  return reloginEmAndamento;
}

/** Avisos para a tela (components/AvisoConexao.jsx). */
export const AVISO_APP = "app-aviso";        // detail: { texto, tipo: "erro" | "info" }
export const ESTADO_CONEXAO = "app-conexao"; // detail: { offline: boolean } (dados vindos da cópia no celular)

let ultimoAviso = 0;
function avisar(texto, tipo = "erro") {
  if (Date.now() - ultimoAviso < 4000) return;   // não empilha avisos
  ultimoAviso = Date.now();
  window.dispatchEvent(new CustomEvent(AVISO_APP, { detail: { texto, tipo } }));
}
const conexao = offline => window.dispatchEvent(new CustomEvent(ESTADO_CONEXAO, { detail: { offline } }));

/** `silencioso`: busca automática em segundo plano. Não mostra avisos e recusa a cópia guardada (pode ser velha). */
export async function apiFetch(path, options = {}, _retry = true) {
  const { silencioso, ...opcoes } = options;
  const adminToken = localStorage.getItem("token");
  const token = adminToken || localStorage.getItem("aluno_token");
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const leitura = !options.method || options.method === "GET";

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { ...opcoes, headers });
  } catch (e) {
    // sem internet (e sem cópia guardada, no caso de leitura)
    if (leitura && !silencioso) conexao(true);
    if (!silencioso) avisar(leitura ? "Sem conexão. Mostrando o que estiver salvo." : "Sem conexão. Tente de novo quando tiver sinal.");
    const erro = new Error("Sem conexão");
    erro.status = 0;
    erro.cause = e;
    throw erro;
  }
  if (leitura && !silencioso) conexao(res.headers.get("X-Do-Cache") === "1");
  if (res.status >= 500 && !silencioso) avisar("O servidor teve um problema. Tente de novo em instantes.");

  if (res.status === 401 && !adminToken && token && _retry && path !== "/admin/login") {
    if (await reloginSilencioso()) return apiFetch(path, options, false);
    window.dispatchEvent(new Event(SESSAO_EXPIRADA));
  }
  if (res.status === 401 && adminToken && path !== "/admin/login") {
    window.dispatchEvent(new Event(ADMIN_SESSAO_EXPIRADA));
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const erro = new Error(err.detail || `Erro ${res.status}`);
    erro.status = res.status;
    throw erro;
  }
  if (res.status === 204) return null;
  return res.json();
}
