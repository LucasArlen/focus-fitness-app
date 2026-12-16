import { useCallback, useState, useEffect } from "react";
import { getFrequencia } from "../api/aluno";

const ID_KEY = "aluno_id";
const NOME_KEY     = "aluno_nome";
const TOKEN_KEY    = "aluno_token";
const APELIDO_KEY  = "aluno_apelido";
const FOTO_KEY     = "aluno_foto";
const SEXO_KEY     = "aluno_sexo";

export function useFrequencia(alunoId, view) {
  const [dados, setDados] = useState(null);
  useEffect(() => {
    if (!alunoId || !["inicio", "perfil", "desafio"].includes(view)) return;
    let pedido = 0;
    function atualizar() {
      if (document.hidden) return;
      const atual = ++pedido;
      getFrequencia()
        .then(freq => { if (atual === pedido) setDados({ alunoId, freq }); })
        .catch(() => { if (atual === pedido) setDados(null); });
    }
    atualizar();
    document.addEventListener("visibilitychange", atualizar);
    window.addEventListener("online", atualizar);
    const timer = window.setInterval(atualizar, 60000);
    return () => {
      pedido++;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", atualizar);
      window.removeEventListener("online", atualizar);
    };
  }, [alunoId, view]);
  return alunoId && dados?.alunoId === alunoId ? dados.freq : null;
}

export function useAluno() {
  const [alunoId, setAlunoId] = useState(() => Number(localStorage.getItem(ID_KEY)) || null);
  const [nome,    setNome]    = useState(() => localStorage.getItem(NOME_KEY)    || "");
  const [apelido, setApelido] = useState(() => localStorage.getItem(APELIDO_KEY) || "");
  const [foto,    setFotoState] = useState(() => localStorage.getItem(FOTO_KEY)  || "");
  const [sexo,    setSexo]    = useState(() => localStorage.getItem(SEXO_KEY) || null);   // ranking definido pelo instrutor: "M" | "F" | null

  const salvarSexo = useCallback((novo) => {
    if (novo) localStorage.setItem(SEXO_KEY, novo);
    else      localStorage.removeItem(SEXO_KEY);
    setSexo(novo || null);
  }, []);

  const salvar = useCallback(({ nome, access_token, aluno_id, sexo }) => {
    localStorage.setItem(NOME_KEY, nome);
    localStorage.setItem(TOKEN_KEY, access_token);
    localStorage.setItem(ID_KEY, aluno_id);
    setAlunoId(aluno_id);
    setNome(nome);
    salvarSexo(sexo);
  }, [salvarSexo]);

  const salvarApelido = useCallback((novoApelido) => {
    if (novoApelido) localStorage.setItem(APELIDO_KEY, novoApelido);
    else             localStorage.removeItem(APELIDO_KEY);
    setApelido(novoApelido || "");
  }, []);

  const salvarFoto = useCallback((novaFoto) => {
    if (novaFoto) localStorage.setItem(FOTO_KEY, novaFoto);
    else          localStorage.removeItem(FOTO_KEY);
    setFotoState(novaFoto || "");
  }, []);

  function limpar() {
    // cópias para uso sem internet (perfil, histórico): não podem aparecer para a próxima conta
    window.caches?.keys()
      .then(nomes => nomes.filter(n => n.endsWith("-api")).forEach(n => caches.delete(n)))
      .catch(() => {});
    localStorage.removeItem(NOME_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(APELIDO_KEY);
    localStorage.removeItem(FOTO_KEY);
    localStorage.removeItem(ID_KEY);
    salvarSexo(null);
    setAlunoId(null);
    setNome("");
    setApelido("");
    setFotoState("");
  }

  // displayNome: apelido if set, else nome
  const displayNome = apelido || nome;

  return { alunoId, nome, apelido, foto, sexo, displayNome, salvar, salvarApelido, salvarFoto, limpar };
}
