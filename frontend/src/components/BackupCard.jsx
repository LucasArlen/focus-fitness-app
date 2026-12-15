import { useEffect, useState } from "react";
import { DatabaseBackup, Download } from "lucide-react";
import { baixarBackup, listarBackups } from "../api/auth";

function quando(segundos) {
  const d = new Date(segundos * 1000);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
const tamanho = bytes => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Backup do banco (aba Ajustes): cópias automáticas no servidor + download manual. */
export default function BackupCard() {
  const [dados,     setDados]     = useState(null);   // { backups, manter }
  const [baixando,  setBaixando]  = useState(false);
  const [msg,       setMsg]       = useState(null);

  function carregar() {
    listarBackups().then(setDados).catch(() => setDados({ backups: [], manter: 14 }));
  }
  useEffect(carregar, []);

  async function baixar() {
    setBaixando(true);
    setMsg(null);
    try {
      const nome = await baixarBackup();
      setMsg({ tipo: "ok", texto: `✓ ${nome} baixado. Guarde fora do Railway (Drive, computador).` });
      carregar();
    } catch {
      setMsg({ tipo: "erro", texto: "✗ Não foi possível baixar. Tente de novo." });
    } finally {
      setBaixando(false);
    }
  }

  const backups = dados?.backups ?? [];
  const ultimo  = backups[0];

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><DatabaseBackup size={18} /></span>
        <span className="dash-card-titulo">Backup</span>
        {ultimo && <span className="dash-badge ok">{backups.length} cópias</span>}
      </div>

      <div className="ajustes-corpo">
        <p className="ajustes-sub">
          O servidor faz uma cópia por dia e guarda as últimas {dados?.manter ?? 14}, além de uma antes de apagar dados.
          {" "}{ultimo ? <>Última: <strong>{quando(ultimo.criado)}</strong>.</> : "Nenhuma cópia ainda."}
        </p>
        <p className="ajustes-sub">
          Essas cópias ficam no mesmo disco do servidor. De vez em quando, baixe uma e guarde em outro lugar.
        </p>
        <button className="dash-action-btn" onClick={baixar} disabled={baixando}>
          {baixando ? "Gerando..." : <><Download size={15} aria-hidden="true" /> Baixar backup agora</>}
        </button>
        {msg && <p className={`cred-feedback ${msg.tipo}`}>{msg.texto}</p>}

        {backups.length > 0 && (
          <ul className="backup-lista">
            {backups.slice(0, 5).map(b => (
              <li key={b.nome}>
                <span>{quando(b.criado)}</span>
                <span className="backup-motivo">{b.nome.split("-").slice(3).join("-").replace(".db", "").replace(/-/g, " ")}</span>
                <span>{tamanho(b.bytes)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
