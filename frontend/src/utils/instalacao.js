/**
 * Instalação do app na tela inicial.
 *
 * O Chrome libera a instalação (beforeinstallprompt) uma vez, logo depois de abrir.
 * Por isso o evento é guardado aqui, fora do React: este arquivo é importado no
 * main.jsx e já está ouvindo antes de qualquer tela existir.
 */
import { useSyncExternalStore } from "react";

export const INSTALADO = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

let evento = null;
const ouvintes = new Set();

function guardar(novo) {
  evento = novo;
  ouvintes.forEach(avisar => avisar());
}

window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); guardar(e); });
window.addEventListener("appinstalled", () => guardar(null));

/** true quando o navegador permite instalar com um toque (Android, ainda não instalado). */
export function usePodeInstalar() {
  return useSyncExternalStore(
    avisar => { ouvintes.add(avisar); return () => ouvintes.delete(avisar); },
    () => evento !== null,
  );
}

/** Abre a confirmação do navegador. O evento só serve uma vez; se a pessoa recusar, o Chrome manda outro depois. */
export async function instalar() {
  const atual = evento;
  if (!atual) return;
  atual.prompt();
  await atual.userChoice;
  if (evento === atual) guardar(null);
}
