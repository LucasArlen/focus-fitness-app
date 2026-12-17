import { useEffect, useRef, useState } from "react";
import { CONFIRMAR } from "../utils/confirmar";

/** Janela de confirmação do app (utils/confirmar.js). Voltar, Esc ou tocar fora = Cancelar. */
export default function Confirmacao() {
  const [pedido, setPedido] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    const onPedido = e => setPedido(anterior => { anterior?.responder(false); return e.detail; });
    window.addEventListener(CONFIRMAR, onPedido);
    return () => window.removeEventListener(CONFIRMAR, onPedido);
  }, []);

  useEffect(() => {
    if (pedido && !ref.current.open) ref.current.showModal();
  }, [pedido]);

  if (!pedido) return null;

  function responder(sim) {
    pedido.responder(sim);
    setPedido(null);
  }

  return (
    <dialog ref={ref} className="confirmacao" aria-labelledby="confirmacao-titulo"
      onClose={() => responder(false)}
      onClick={e => { if (e.target === ref.current) responder(false); }}>
      <div className="confirmacao-corpo">
        <p id="confirmacao-titulo" className="confirmacao-titulo">{pedido.titulo}</p>
        {pedido.texto && <p className="confirmacao-texto">{pedido.texto}</p>}
        <div className="form-acoes">
          <button type="button" className="btn-contorno" onClick={() => responder(false)}>Cancelar</button>
          <button type="button" className={pedido.perigo ? "btn-publicar confirmacao-perigo" : "btn-publicar"} onClick={() => responder(true)}>
            {pedido.acao}
          </button>
        </div>
      </div>
    </dialog>
  );
}
