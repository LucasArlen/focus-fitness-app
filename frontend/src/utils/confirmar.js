/** Perguntas e avisos de erro com a cara do app, no lugar dos popups do navegador. */
import { AVISO_APP } from "../api/client";

export const CONFIRMAR = "app-confirmar";

/**
 * Pergunta antes de fazer algo. Quem mostra é components/Confirmacao.jsx.
 * `acao` é o texto do botão; `perigo` pinta de vermelho (apagar, sair).
 * Uso: if (!await confirmar({ titulo, texto, acao })) return;
 */
export const confirmar = opcoes => new Promise(responder => {
  window.dispatchEvent(new CustomEvent(CONFIRMAR, { detail: { perigo: true, ...opcoes, responder } }));
});

/** Mostra o erro de uma ação. Sem conexão e erro do servidor o apiFetch já avisou. */
export function avisarErro(err, padrao = "Não deu certo. Tente de novo.") {
  if (err?.status === 0 || err?.status >= 500) return;
  window.dispatchEvent(new CustomEvent(AVISO_APP, { detail: { texto: err?.message || padrao, tipo: "erro" } }));
}
