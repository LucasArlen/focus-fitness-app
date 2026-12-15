import { apiFetch } from './client';

export async function getVapidKey() {
  const data = await apiFetch('/push/vapid-key');
  return data.publicKey;
}

export async function subscribePush(subscription) {
  return apiFetch('/push/subscribe', {
    method: 'POST',
    body: JSON.stringify(subscription),
  });
}

export async function unsubscribePush(subscription) {
  return apiFetch('/push/unsubscribe', {
    method: 'DELETE',
    body: JSON.stringify(subscription),
  });
}

/** Converte a chave pública VAPID (base64url) para Uint8Array que o browser espera. */
export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64  = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw     = atob(base64);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

const PUSH_SUPORTADO = typeof window !== "undefined"
  && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

function mesmaChave(a, b) {
  if (!a || !b) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/**
 * Garante que este celular está inscrito com a chave atual do servidor e que o
 * servidor conhece a inscrição. Seguro chamar sempre (é idempotente).
 */
async function inscrever() {
  const reg = await navigator.serviceWorker.ready;
  const chave = urlBase64ToUint8Array(await getVapidKey());
  let sub = await reg.pushManager.getSubscription();
  if (sub && !mesmaChave(sub.options?.applicationServerKey, chave)) {
    await sub.unsubscribe();     // inscrita com outra chave: refaz
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave });
  const { endpoint, keys } = sub.toJSON();
  await subscribePush({ endpoint, keys });
}

/** Pede permissão e inscreve. Devolve "granted" | "denied" | "unsupported". */
export async function ativarPush() {
  if (!PUSH_SUPORTADO) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  await inscrever();
  return "granted";
}

/** Ao abrir o app: se a permissão já foi dada, confirma a inscrição no servidor. */
export async function sincronizarPush() {
  if (!PUSH_SUPORTADO || Notification.permission !== "granted") return;
  try { await inscrever(); } catch { /* sem rede agora: tenta na próxima abertura */ }
}

/** Admin: { inscritos } */
export const statusPush = () => apiFetch("/admin/push");

/** Admin: envia notificação de teste. { inscritos, enviados, falhas, removidos } */
export const enviarTestePush = () => apiFetch("/admin/push/teste", { method: "POST" });
