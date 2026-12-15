const BASE = "/api";

/** Disparado quando a sessão do aluno não pode ser recuperada (App volta ao onboarding). */
export const SESSAO_EXPIRADA = "aluno-sessao-expirada";

/** Disparado quando o login de admin expira ou foi derrubado (senha trocada em outro aparelho). */
export const ADMIN_SESSAO_EXPIRADA = "admin-sessao-expirada";

let reloginEmAndamento = null;

/**
 * Token do aluno inválido (expirou, chave trocada, banco resetado):
 * tenta entrar de novo em silêncio com o nome + convite salvos neste celular.
 * Só funciona se o nome ainda não foi reivindicado por outro celular.
 */
function reloginSilencioso() {
  if (reloginEmAndamento) return reloginEmAndamento;
  const nome   = localStorage.getItem("aluno_nome");
  const convite = localStorage.getItem("invite_code");
  if (!nome || !convite) return Promise.resolve(false);

  reloginEmAndamento = fetch(`${BASE}/aluno/cadastro`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nome, invite_code: convite }),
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

export async function apiFetch(path, options = {}, _retry = true) {
  const adminToken = localStorage.getItem("token");
  const token = adminToken || localStorage.getItem("aluno_token");
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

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
