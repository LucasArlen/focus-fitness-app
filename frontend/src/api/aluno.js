import { apiFetch } from "./client";

export const cadastrarAluno = (nome, invite_code, codigo) =>
  apiFetch("/aluno/cadastro", { method: "POST", body: JSON.stringify({ nome, invite_code, codigo }) });

export const renovarToken = () =>
  apiFetch("/aluno/renovar", { method: "POST" });

/** Código para entrar com esta conta em outro celular. */
export const gerarCodigoAcesso = () =>
  apiFetch("/aluno/codigo", { method: "POST" });

export const gerarCodigoAcessoAdmin = (nome) =>
  apiFetch(`/admin/alunos/${encodeURIComponent(nome)}/codigo`, { method: "POST" });

export const getPerfil = () =>
  apiFetch("/aluno/perfil");

export const updatePerfil = (body) =>
  apiFetch("/aluno/perfil", { method: "PATCH", body: JSON.stringify(body) });
