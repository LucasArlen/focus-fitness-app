import { apiFetch } from "./client";

export const getRankingMensal = (mes = "")  => apiFetch(`/ranking/mensal${mes ? `?mes=${mes}` : ""}`);
export const getFotosRanking = () => apiFetch("/ranking/fotos");
export const getEvolucaoAluno = (nome, id) =>
  apiFetch(id ? `/ranking/id/${id}` : `/ranking/aluno/${encodeURIComponent(nome)}`);
export const getMeuHistorico = () => apiFetch("/aluno/historico");
export const getHistorico     = (aluno = "") =>
  apiFetch(`/treino/historico${aluno ? `?aluno=${encodeURIComponent(aluno)}` : ""}`);
export const getTreino        = (id)        => apiFetch(`/treino/${id}`);
