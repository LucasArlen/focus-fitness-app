import { ChevronLeft } from "lucide-react";

/**
 * Cabeçalho padrão de todas as telas.
 *
 * - Linha fixa: logo (com o toque longo que abre o login admin, quando
 *   onLogoStart/onLogoEnd vierem) e, à direita, `acoes` (ex.: selo ADMIN, Sair).
 *   O botão de tema é fixo e fica sempre no canto direito.
 * - Título grande da página, com `sub` opcional (ex.: data), `extra` ao lado
 *   do título (ex.: contador) e botão de voltar quando `onVoltar` vier.
 */
export default function PageHeader({ titulo, sub, extra, acoes, onVoltar, voltarLabel = "Voltar", onLogoStart, onLogoEnd }) {
  const toqueLongo = onLogoStart
    ? {
        onMouseDown: onLogoStart, onMouseUp: onLogoEnd, onMouseLeave: onLogoEnd,
        onTouchStart: onLogoStart, onTouchEnd: onLogoEnd, onTouchCancel: onLogoEnd,
        onContextMenu: e => e.preventDefault(),
      }
    : {};

  return (
    <>
      <header className="app-header">
        <span className="logo" {...toqueLongo}>Focus Fitness</span>
        {acoes && <div className="app-header-acoes">{acoes}</div>}
      </header>

      {(titulo || onVoltar) && (
        <div className="page-titulo">
          {onVoltar && (
            <button className="page-voltar" onClick={onVoltar}>
              <ChevronLeft size={16} aria-hidden="true" /> {voltarLabel}
            </button>
          )}
          {titulo && (
            <div className="page-titulo-linha">
              <h1>{titulo}</h1>
              {extra && <div className="page-titulo-extra">{extra}</div>}
            </div>
          )}
          {sub && <p className="page-sub">{sub}</p>}
        </div>
      )}
    </>
  );
}
