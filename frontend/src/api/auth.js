import { apiFetch } from "./client";

export const adminLogin = (username, password) =>
  apiFetch("/admin/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });

/** { usuario, senha_padrao, senha_min } */
export const getSeguranca = () => apiFetch("/admin/seguranca");

/** Exige a senha atual. Devolve um login novo (os outros aparelhos saem do admin). */
export const alterarCredenciais = (senha_atual, username, password) =>
  apiFetch("/admin/credenciais", {
    method: "PUT",
    body: JSON.stringify({ senha_atual, username, password }),
  });

/** { backups: [{ nome, bytes, criado }], manter } */
export const listarBackups = () => apiFetch("/admin/backups");

/** Faz uma cópia (banco + fotos, .zip) e baixa no aparelho. Exige a senha do admin. Devolve o nome do arquivo. */
export async function baixarBackup(senha) {
  const token = localStorage.getItem("token");
  const res = await fetch("/api/admin/backup/baixar", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ senha }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const erro = new Error(err.detail || `Erro ${res.status}`);
    erro.status = res.status;
    throw erro;
  }
  const nome = (res.headers.get("content-disposition") || "").match(/filename="?([^"]+)"?/)?.[1] || "quadro-backup.db";
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return nome;
}

/** Prepara o app para liberar (apaga dados de teste, novo convite, troca chaves). Exige a senha do admin. */
export const prepararLancamento = (senha, confirmacao) =>
  apiFetch("/admin/preparar-lancamento", {
    method: "POST",
    body: JSON.stringify({ senha, confirmacao }),
  });
