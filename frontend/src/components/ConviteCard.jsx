import { useEffect, useState } from "react";
import { Download, Link2, RotateCcw, Share2, TriangleAlert } from "lucide-react";
import { getInvite, regenerarConvite } from "../api/invite";

/** Convite de novos alunos: QR, código, compartilhar e gerar novo (aba Alunos do admin). */
export default function ConviteCard() {
  const [inviteCode,     setInviteCode]     = useState("");
  const [regenerando,    setRegenerando]    = useState(false);
  const [confirmarRegen, setConfirmarRegen] = useState(false);
  const [linkCopiado,    setLinkCopiado]    = useState(false);

  useEffect(() => {
    getInvite().then(r => setInviteCode(r.code)).catch(() => {});
  }, []);

  const inviteUrl  = inviteCode ? `${window.location.origin}/?c=${inviteCode}` : "";
  const qrImageUrl = inviteUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=20&color=e8ff47&bgcolor=141414&data=${encodeURIComponent(inviteUrl)}`
    : "";

  async function handleRegenar() {
    setRegenerando(true);
    try {
      const r = await regenerarConvite();
      setInviteCode(r.code);
    } catch { /* silencioso */ }
    finally { setRegenerando(false); setConfirmarRegen(false); }
  }

  async function compartilharLink() {
    try {
      await navigator.share({ title: "Focus Fitness", url: inviteUrl });
    } catch {
      try {
        await navigator.clipboard.writeText(inviteUrl);
        setLinkCopiado(true);
        setTimeout(() => setLinkCopiado(false), 2500);
      } catch { /* silencioso */ }
    }
  }

  async function compartilharQR() {
    try {
      const blob = await fetch(qrImageUrl).then(r => r.blob());
      const file = new File([blob], "qr-academia.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: "QR Code — Focus Fitness", files: [file] });
        return;
      }
    } catch { /* silencioso */ }
    await compartilharLink();
  }

  if (!inviteCode) return null;

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><Link2 size={18} /></span>
        <span className="dash-card-titulo">Convite de novos alunos</span>
        <span className="dash-badge ok">Ativo</span>
      </div>

      <div className="dash-qr-wrap">
        <img className="dash-qr-img" src={qrImageUrl} alt="QR Code de convite" />
      </div>

      <div className="dash-invite-code">
        <span className="dash-invite-label">Código</span>
        <code className="dash-invite-valor">{/^[A-Z0-9]{6}$/.test(inviteCode) ? `${inviteCode.slice(0, 3)} ${inviteCode.slice(3)}` : inviteCode}</code>
      </div>

      <div className="invite-qr-actions">
        <button className="invite-qr-btn" onClick={compartilharLink}>
          {linkCopiado ? "✓ Copiado" : <><Share2 size={14} aria-hidden="true" /> Compartilhar link</>}
        </button>
        <button className="invite-qr-btn" onClick={compartilharQR}>
          <Download size={14} aria-hidden="true" /> Salvar QR
        </button>
      </div>

      {!confirmarRegen ? (
        <button className="invite-toggle-qr" onClick={() => setConfirmarRegen(true)}>
          <RotateCcw size={13} aria-hidden="true" /> Gerar novo código
        </button>
      ) : (
        <div className="invite-regen-confirm">
          <span className="invite-regen-aviso">
            <TriangleAlert size={14} aria-hidden="true" /> O link e o QR atuais param de funcionar,
            inclusive o QR impresso na academia e o convite salvo no celular de quem ainda não entrou.
          </span>
          <div className="invite-regen-acoes">
            <button className="invite-qr-btn danger" onClick={handleRegenar} disabled={regenerando}>
              {regenerando ? "..." : "Confirmar"}
            </button>
            <button className="invite-cancelar" onClick={() => setConfirmarRegen(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
