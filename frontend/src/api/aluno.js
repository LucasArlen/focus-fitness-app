import { apiFetch } from "./client";

export const cadastrarAluno = (nome, invite_code, codigo) =>
  apiFetch("/aluno/cadastro", { method: "POST", body: JSON.stringify({ nome, invite_code, codigo }) });

export const getFrequencia = () => apiFetch("/aluno/frequencia");

export const renovarToken = () =>
  apiFetch("/aluno/renovar", { method: "POST" });

/** Código para entrar com esta conta em outro celular. */
export const gerarCodigoAcesso = () =>
  apiFetch("/aluno/codigo", { method: "POST" });

export const gerarCodigoAcessoAdmin = (id) =>
  apiFetch(`/admin/alunos/id/${id}/codigo`, { method: "POST" });

/** Admin: todos os alunos [{ aluno_id, nome, apelido, sexo }], para anotar resultados. */
export const getNomesAlunos = () => apiFetch("/alunos/nomes");

/** Admin: define ou remove (null) o apelido do aluno. */
export const putApelidoAluno = (id, apelido) =>
  apiFetch(`/admin/alunos/id/${id}/apelido`, { method: "PUT", body: JSON.stringify({ apelido }) });

/** Admin: remove o aluno e tudo que é dele. Não dá para desfazer. */
export const removerAluno = (id) =>
  apiFetch(`/admin/alunos/id/${id}`, { method: "DELETE" });

/** Admin: define em qual ranking o aluno entra. sexo: "M", "F" ou null. */
export const putSexoAluno = (id, sexo) =>
  apiFetch(`/admin/alunos/id/${id}/sexo`, { method: "PUT", body: JSON.stringify({ sexo }) });

export const getPerfil = () =>
  apiFetch("/aluno/perfil");

export const updatePerfil = (body) =>
  apiFetch("/aluno/perfil", { method: "PATCH", body: JSON.stringify(body) });
