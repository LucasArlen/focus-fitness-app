import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { getContato, putContato } from "../api/contato";

/** 5585999990000 → (85) 99999-0000 */
const formatar = n => n.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");

/** WhatsApp que recebe os problemas do app (aba Ajustes). */
export default function ContatoCard() {
  const [salvo,    setSalvo]    = useState(null);   // null = ainda não carregou
  const [numero,   setNumero]   = useState("");
  const [status,   setStatus]   = useState(null);   // { tipo: "ok" | "erro", msg }
  const [salvando, setSalvando] = useState(false);

  function mostrar({ whatsapp }) {
    setSalvo(formatar(whatsapp));
    setNumero(formatar(whatsapp));
  }
  useEffect(() => {
    getContato().then(mostrar).catch(() => setStatus({ tipo: "erro", msg: "Não deu para carregar o número atual." }));
  }, []);

  async function salvar(e) {
    e.preventDefault();
    setSalvando(true);
    setStatus(null);
    try {
      const r = await putContato(numero);
      mostrar(r);
      setStatus({ tipo: "ok", msg: r.whatsapp ? "✓ Salvo! Os alunos já veem o contato no Perfil." : "✓ Contato removido." });
    } catch (err) {
      setStatus({ tipo: "erro", msg: err.message });
    } finally { setSalvando(false); }
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><MessageCircle size={18} /></span>
        <span className="dash-card-titulo">Contato para problemas</span>
      </div>
      <form className="ajustes-corpo" onSubmit={salvar}>
        <p className="ajustes-sub">Os alunos veem "Relatar um problema" no Perfil, que abre uma conversa neste WhatsApp.</p>
        <label className="campo">
          <span className="campo-rotulo">WhatsApp com DDD</span>
          <input className="cred-input" type="tel" inputMode="tel" autoComplete="off" maxLength={25}
            placeholder="(00) 00000-0000" value={numero}
            onChange={e => { setNumero(e.target.value); setStatus(null); }} />
          {salvo && <span className="campo-dica">Deixe vazio para tirar o contato do app.</span>}
        </label>
        {status && <p role="status" className={`cred-feedback ${status.tipo}`}>{status.msg}</p>}
        <button type="submit" className="btn-publicar" disabled={salvando || numero.trim() === (salvo ?? "")}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </form>
    </div>
  );
}
