import { apiFetch } from "./client";

export const cadastrarAluno = (nome, invite_code, codigo, sexo) =>
  apiFetch("/aluno/cadastro", { method: "POST", body: JSON.stringify({ nome, invite_code, codigo, sexo }) });

export const getFrequencia = () => apiFetch("/aluno/frequencia");

export const renovarToken = () =>
  apiFetch("/aluno/renovar", { method: "POST" });

/** Código para entrar com esta conta em outro celular. */
export const gerarCodigoAcesso = () =>
  apiFetch("/aluno/codigo", { method: "POST" });

export const gerarCodigoAcessoAdmin = (id) =>
  apiFetch(`/admin/alunos/id/${id}/codigo`, { method: "POST" });

/** Admin: corrige a categoria (treino e ranking) do aluno. sexo: "M", "F" ou null. */
export const putSexoAluno = (id, sexo) =>
  apiFetch(`/admin/alunos/id/${id}/sexo`, { method: "PUT", body: JSON.stringify({ sexo }) });

export const getPerfil = () =>
  apiFetch("/aluno/perfil");

export const updatePerfil = (body) =>
  apiFetch("/aluno/perfil", { method: "PATCH", body: JSON.stringify(body) });
