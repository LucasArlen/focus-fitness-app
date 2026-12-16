import { apiFetch } from "./client";

export const getTreinoHoje    = ()     => apiFetch("/treino/hoje");
export const getTreinoAmanha  = ()     => apiFetch("/treino/amanha");   // null se ainda não saiu
export const getTreinoUltimo  = ()     => apiFetch("/treino/ultimo");
export const getTreinoPorData = (data) => apiFetch(`/treino/data/${data}`);
export const getSemana        = (data) => apiFetch(`/treino/semana${data ? `?data=${data}` : ""}`);

export const postTreino = (body) =>
  apiFetch("/treino", { method: "POST", body: JSON.stringify(body) });
