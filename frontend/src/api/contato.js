import { apiFetch } from "./client";

/** WhatsApp que recebe os relatos de problema ("" = nenhum definido). */
export const getContato = () => apiFetch("/contato", { silencioso: true });

export const putContato = (whatsapp) =>
  apiFetch("/contato", { method: "PUT", body: JSON.stringify({ whatsapp }) });
