import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { ativarPush, enviarTestePush, statusPush } from "../api/push";

const estadoPermissao = () =>
  typeof window === "undefined" || !("Notification" in window) ? "unsupported" : Notification.permission;

/** Notificações (aba Ajustes): ativar neste celular, quantos recebem e teste de envio. */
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
      if (r === "denied") setMsg({ tipo: "erro", texto: "Permissão negada. Libere as notificações nas configurações do navegador." });
      if (r === "unsupported") setMsg({ tipo: "erro", texto: "Este navegador não suporta notificações. No iPhone, instale o app na tela de início." });
      carregar();
    } catch {
      setMsg({ tipo: "erro", texto: "Não foi possível ativar. Tente de novo." });
    } finally { setOcupado(false); }
  }

  async function testar() {
    setOcupado(true); setMsg(null);
    try {
      const r = await enviarTestePush();
      if (r.inscritos === 0) setMsg({ tipo: "erro", texto: "Nenhum celular inscrito ainda." });
      else setMsg({
        tipo: r.falhas ? "erro" : "ok",
        texto: `Enviada para ${r.enviados} de ${r.inscritos} ${r.inscritos === 1 ? "celular" : "celulares"}`
          + (r.falhas ? ` · ${r.falhas} com erro` : "")
          + (r.removidos ? ` · ${r.removidos} inscrição(ões) antiga(s) removida(s)` : "") + ".",
      });
      carregar();
    } catch {
      setMsg({ tipo: "erro", texto: "Erro ao enviar o teste." });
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
          Avisam alunos inscritos quando sai treino, aviso, pontuação e ranking.
          {" "}Neste celular: <strong>{permissao === "granted" ? "ativadas" : permissao === "denied" ? "bloqueadas" : permissao === "unsupported" ? "não suportadas" : "desativadas"}</strong>.
        </p>
        {permissao !== "granted" && permissao !== "unsupported" && (
          <button className="dash-action-btn" onClick={ativar} disabled={ocupado}>Ativar neste celular</button>
        )}
        <button className="dash-action-btn" onClick={testar} disabled={ocupado}>
          {ocupado ? "..." : "Enviar notificação de teste"}
        </button>
        {msg && <p className={`cred-feedback ${msg.tipo}`}>{msg.texto}</p>}
      </div>
    </div>
  );
}
