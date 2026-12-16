import { useEffect, useState } from "react";
import { dataLocal } from "../utils/data";

const AUSENCIA_MS = 5 * 60_000;

/**
 * Número que muda quando a pessoa volta ao app com dados velhos: virou o dia ou
 * (aluno) ficou mais de 5 minutos fora. Usado como key, a tela busca tudo de novo.
 * O app instalado fica dias aberto em segundo plano; sem isso, mostrava o treino de ontem.
 */
export default function useRetorno(soNaViradaDoDia) {
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let dia = dataLocal();
    let saiu = Date.now();
    function mudou() {
      if (document.hidden) { saiu = Date.now(); return; }
      const virou = dataLocal() !== dia;
      if (virou || (!soNaViradaDoDia && Date.now() - saiu > AUSENCIA_MS)) {
        dia = dataLocal();
        setVersao(v => v + 1);
      }
    }
    document.addEventListener("visibilitychange", mudou);
    return () => document.removeEventListener("visibilitychange", mudou);
  }, [soNaViradaDoDia]);
  return versao;
}
