import { useState } from "react";
import { Share, Smartphone, X } from "lucide-react";
import { INSTALADO, IOS, instalar, usePodeInstalar } from "../utils/instalacao";

const FECHADO = "instalar_fechado";   // sessionStorage: volta na próxima vez que abrir

/**
 * Barra "Instale o app": fica acima do menu, em todas as abas, até a pessoa instalar.
 * `entrada`: na tela de entrar, só no iPhone. Lá o app instalado não aproveita o login
 * feito no Safari, então é melhor instalar antes de entrar.
 */
export default function InstallBanner({ entrada = false }) {
  const podeInstalar = usePodeInstalar();
  const [fechado, setFechado] = useState(() => !!sessionStorage.getItem(FECHADO));
  const [passos, setPassos]   = useState(false);

  if (INSTALADO || fechado || (entrada ? !IOS : !IOS && !podeInstalar)) return null;

  function fechar() {
    sessionStorage.setItem(FECHADO, "1");
    setFechado(true);
  }

  return (
    <aside className={`install-banner ${entrada ? "" : "fixo"}`} aria-label="Instalar o app">
      <div className="install-banner-linha">
        <span className="install-banner-icon"><Smartphone size={20} aria-hidden="true" /></span>
        <span className="install-banner-texto">{entrada ? "Instale o app antes de entrar" : "Instale o app no celular"}</span>
        <button type="button" className="install-banner-btn"
          aria-expanded={IOS ? passos : undefined}
          onClick={IOS ? () => setPassos(v => !v) : instalar}>
          {IOS ? "Como instalar" : "Instalar"}
        </button>
        {!entrada && (
          <button type="button" className="install-banner-fechar" aria-label="Fechar por agora" onClick={fechar}>
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {IOS && passos && (
        <ol className="install-banner-passos">
          <li>No Safari, toque em <Share size={15} aria-hidden="true" /> <strong>Compartilhar</strong>. Se não aparecer, toque antes em <strong>•••</strong>.</li>
          <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
          <li>{entrada
            ? "Abra pelo ícone novo e entre com o código da academia."
            : <>Abra pelo ícone novo e entre de novo. O código de acesso você gera aqui, em <strong>Perfil</strong>.</>}</li>
        </ol>
      )}
    </aside>
  );
}
