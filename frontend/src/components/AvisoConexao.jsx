import { useEffect, useState } from "react";
import { CloudOff, TriangleAlert } from "lucide-react";
import { AVISO_APP, ESTADO_CONEXAO } from "../api/client";

/**
 * Faixa de "sem internet" (dados da cópia no celular) e aviso rápido de erro
 * (ação que não foi feita por falta de sinal ou erro do servidor).
 */
export default function AvisoConexao() {
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [aviso,   setAviso]   = useState(null);

  useEffect(() => {
    let timer;
    const onAviso   = e => { setAviso(e.detail); clearTimeout(timer); timer = setTimeout(() => setAviso(null), 4000); };
    const onConexao = e => setOffline(e.detail.offline);
    const semRede   = () => setOffline(true);
    window.addEventListener(AVISO_APP, onAviso);
    window.addEventListener(ESTADO_CONEXAO, onConexao);
    window.addEventListener("offline", semRede);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(AVISO_APP, onAviso);
      window.removeEventListener(ESTADO_CONEXAO, onConexao);
      window.removeEventListener("offline", semRede);
    };
  }, []);

  return (
    <>
      {offline && (
        <div className="faixa-offline" role="status">
          <CloudOff size={14} aria-hidden="true" /> Sem internet · mostrando os últimos dados salvos
        </div>
      )}
      {aviso && (
        <div className={`aviso-toast ${aviso.tipo}`} role="alert" onClick={() => setAviso(null)}>
          <TriangleAlert size={16} aria-hidden="true" /> {aviso.texto}
        </div>
      )}
    </>
  );
}
