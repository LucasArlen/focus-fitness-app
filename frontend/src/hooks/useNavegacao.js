import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Onde a pessoa está: `view` (aba ou tela), `editor` (editor de treino do Painel) e
 * `dia` (treino ou editor aberto em outro dia; null = hoje).
 *
 * Cada troca de tela entra no histórico do navegador, para o voltar do celular
 * passar pelas telas visitadas em vez de sair do app.
 */
export const tela = (view, extra) => ({ view, editor: false, dia: null, ...extra });

const igual = (a, b) => !!a && !!b && a.view === b.view && a.editor === b.editor && a.dia === b.dia;

/** `base`: tela inicial do app. Se ele abriu direto em outra (notificação), o voltar passa por ela antes de sair. */
export default function useNavegacao(inicial, base) {
  const [nav, setNav] = useState(inicial);
  const atual    = useRef(nav);
  const voltando = useRef(false);

  const mostrar = useCallback(novo => { atual.current = novo; setNav(novo); }, []);

  useEffect(() => {
    const abertura = atual.current;
    window.history.replaceState({ nav: base, anterior: null }, "");
    if (!igual(abertura, base)) window.history.pushState({ nav: abertura, anterior: base }, "");

    function aoVoltar(e) {
      voltando.current = false;
      mostrar(e.state?.nav ?? base);
    }
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
    // só na abertura do app
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navegar = useCallback(destino => {
    if (voltando.current || igual(destino, atual.current)) return;
    // ir para a tela de onde veio é voltar: alternar entre duas abas não empilha
    if (igual(destino, window.history.state?.anterior)) {
      voltando.current = true;
      window.history.back();
      return;
    }
    window.history.pushState({ nav: destino, anterior: atual.current }, "");
    mostrar(destino);
  }, [mostrar]);

  /** Troca a tela sem deixar a atual para trás (entrar, sair, sessão vencida). */
  const substituir = useCallback(destino => {
    window.history.replaceState({ ...window.history.state, nav: destino }, "");
    mostrar(destino);
  }, [mostrar]);

  return { nav, navegar, substituir };
}
