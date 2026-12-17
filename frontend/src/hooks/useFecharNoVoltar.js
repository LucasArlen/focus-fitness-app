import { useEffect, useRef } from "react";

/**
 * Enquanto `aberto`, o voltar do Android (e o Esc) fecha o que está por cima da tela
 * em vez de trocar de página. Onde o navegador não tem CloseWatcher (iPhone), não muda nada.
 */
export default function useFecharNoVoltar(aberto, fechar) {
  const ref = useRef(fechar);
  useEffect(() => { ref.current = fechar; });
  useEffect(() => {
    if (!aberto || !("CloseWatcher" in window)) return;
    const vigia = new window.CloseWatcher();
    vigia.onclose = () => ref.current();
    return () => vigia.destroy();
  }, [aberto]);
}
