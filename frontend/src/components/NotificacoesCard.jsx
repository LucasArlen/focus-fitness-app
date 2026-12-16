import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { ativarPush, statusPush } from "../api/push";

const estadoPermissao = () =>
  typeof window === "undefined" || !("Notification" in window) ? "unsupported" : Notification.permission;

/** Notificações (aba Ajustes): quantos celulares recebem e ativar neste celular. */
export default function NotificacoesCard() {
  const [inscritos, setInscritos] = useState(null);
  const [permissao, setPermissao] = useState(estadoPermissao);
  const [ocupado,   setOcupado]   = useState(false);
  const [msg,       setMsg]       = useState(null);

  function carregar() {
    statusPush().then(r => setInscritos(r.inscritos)).catch(() => {});
  }
  useEffect(carregar, []);

  async function ativar() {
    setOcupado(true); setMsg(null);
    try {
      const r = await ativarPush();
      setPermissao(estadoPermissao());
      if (r === "denied") setMsg("Permissão negada. Libere as notificações nas configurações do navegador.");
      if (r === "unsupported") setMsg("Este navegador não suporta notificações. No iPhone, instale o app na tela de início.");
      carregar();
    } catch {
      setMsg("Não foi possível ativar. Tente de novo.");
    } finally { setOcupado(false); }
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><Bell size={18} /></span>
        <span className="dash-card-titulo">Notificações</span>
        {inscritos != null && <span className="dash-badge ok">{inscritos} {inscritos === 1 ? "celular" : "celulares"}</span>}
      </div>
      <div className="ajustes-corpo">
        <p className="ajustes-sub">
          Os alunos recebem quando sai treino, aviso, resultado e ranking.
          {" "}Neste celular: <strong>{permissao === "granted" ? "ativadas" : permissao === "denied" ? "bloqueadas" : permissao === "unsupported" ? "não suportadas" : "desativadas"}</strong>.
        </p>
        {permissao === "default" && (
          <button className="btn-contorno" onClick={ativar} disabled={ocupado}>
            {ocupado ? "Ativando..." : "Ativar neste celular"}
          </button>
        )}
        {permissao === "denied" && !msg && (
          <p className="campo-dica">Para receber aqui, libere as notificações deste app nas configurações do celular.</p>
        )}
        {msg && <p className="cred-feedback erro">{msg}</p>}
      </div>
    </div>
  );
}
