import { useCallback, useEffect, useRef, useState } from "react";
import { getReacoes, toggleReacao } from "../api/reacao";

const INTERVALO_MS = 10_000;
const NENHUMA = { contagens: {}, meu_emoji: null };

/**
 * Reações do treino aberto, com as dos outros alunos chegando sozinhas: busca ao
 * abrir, a cada 10 s com a tela visível e ao voltar para o app. Uma busca só para o
 * treino inteiro. Devolve [reacoes por linha, reagir(linhaId, emoji)].
 */
export default function useReacoes(linhaIds) {
  const [reacoes, setReacoes] = useState({});
  const ids = linhaIds.join(",");
  const toques = useRef(0);      // muda a cada toque: resposta pedida antes dele é descartada
  const enviando = useRef(0);

  const buscar = useCallback(async () => {
    if (!ids || enviando.current) return;
    const antes = toques.current;
    try {
      const novas = await getReacoes(ids.split(","));
      if (antes === toques.current) setReacoes(novas);
    } catch { /* sem sinal: ficam as que já estão na tela */ }
  }, [ids]);

  useEffect(() => {
    const seVisivel = () => { if (!document.hidden) buscar(); };
    buscar();
    const timer = setInterval(seVisivel, INTERVALO_MS);
    document.addEventListener("visibilitychange", seVisivel);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", seVisivel);
    };
  }, [buscar]);

  async function reagir(linhaId, emoji) {
    const anterior = reacoes[linhaId] || NENHUMA;
    toques.current++;
    setReacoes(todas => {
      const atual = todas[linhaId] || NENHUMA;
      const meu = atual.meu_emoji === emoji ? null : emoji;
      const contagens = { ...atual.contagens };
      if (atual.meu_emoji) {
        contagens[atual.meu_emoji] = (contagens[atual.meu_emoji] || 1) - 1;
        if (contagens[atual.meu_emoji] <= 0) delete contagens[atual.meu_emoji];
      }
      if (meu) contagens[meu] = (contagens[meu] || 0) + 1;
      return { ...todas, [linhaId]: { contagens, meu_emoji: meu } };
    });
    enviando.current++;
    try {
      await toggleReacao(linhaId, emoji);
    } catch {
      setReacoes(todas => ({ ...todas, [linhaId]: anterior }));   // não foi enviada: desfaz
    }
    enviando.current--;
    buscar();
  }

  return [reacoes, reagir];
}
