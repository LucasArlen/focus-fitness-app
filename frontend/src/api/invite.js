import { apiFetch } from "./client";

export const getInvite     = ()  => apiFetch("/invite");
export const regenerarConvite = (senha) => apiFetch("/invite/regenerate", {
  method: "POST",
  body: JSON.stringify({ senha }),
});
