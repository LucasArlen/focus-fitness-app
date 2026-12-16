import { useEffect, useState } from "react";
import { ChevronDown, DatabaseBackup, Download, Eye, EyeOff } from "lucide-react";
import { baixarBackup, listarBackups } from "../api/auth";

function quando(segundos) {
  const d = new Date(segundos * 1000);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
const tamanho = bytes => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Backup (aba Ajustes). Fica recolhido: é usado de vez em quando, e o arquivo
 * tem todos os dados — por isso o download também pede a senha do admin.
 */
export default function BackupCard() {
  const [dados,    setDados]    = useState(null);   // { backups, manter }
  const [aberto,   setAberto]   = useState(false);
  const [senha,    setSenha]    = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [msg,      setMsg]      = useState(null);

  function carregar() {
    listarBackups().then(setDados).catch(() => setDados({ backups: [], manter: 14 }));
  }
  useEffect(carregar, []);

  async function baixar(e) {
    e.preventDefault();
    setBaixando(true);
    setMsg(null);
    try {
      const nome = await baixarBackup(senha);
      setSenha("");
      setMsg({ tipo: "ok", texto: `✓ ${nome} baixado. Guarde fora do Railway (Drive, computador).` });
      carregar();
    } catch (err) {
      setMsg({ tipo: "erro", texto: err.status === 403 ? "✗ Senha incorreta." : `✗ ${err.message || "Não foi possível baixar."}` });
    } finally {
      setBaixando(false);
    }
  }

  const backups = dados?.backups ?? [];
  const ultimo  = backups[0];

  return (
    <div className={`dash-card ${aberto ? "" : "backup-recolhido"}`}>
      <button className="dash-card-header backup-cabecalho" onClick={() => setAberto(v => !v)} aria-expanded={aberto}>
        <span className="dash-card-icon"><DatabaseBackup size={18} /></span>
        <span className="dash-card-titulo">
          Backup
          <span className="backup-resumo">{ultimo ? `Última cópia: ${quando(ultimo.criado)}` : "Nenhuma cópia ainda"}</span>
        </span>
        <ChevronDown size={18} className={`backup-seta ${aberto ? "aberta" : ""}`} aria-hidden="true" />
      </button>

      {aberto && (
        <div className="ajustes-corpo">
          <p className="ajustes-sub">
            O servidor faz uma cópia por dia e guarda as últimas {dados?.manter ?? 14}, além de uma antes de apagar dados.
            Essas cópias ficam no mesmo disco do servidor: de vez em quando, baixe uma e guarde em outro lugar.
          </p>

          <form className="backup-baixar" onSubmit={baixar}>
            <p className="ajustes-sub">O arquivo tem todos os dados do app, por isso pede a senha.</p>
            <span className="campo-rotulo">Senha do admin</span>
            <div className="input-senha-wrap">
              <input
                className="cred-input"
                type={verSenha ? "text" : "password"}
                aria-label="Senha do admin"
                value={senha}
                onChange={e => { setSenha(e.target.value); setMsg(null); }}
                autoComplete="current-password"
              />
              <button type="button" className="btn-ver-senha" aria-label={verSenha ? "Esconder senha" : "Mostrar senha"} onClick={() => setVerSenha(v => !v)}>
                {verSenha ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <button type="submit" className="btn-contorno" disabled={!senha || baixando}>
              {baixando ? "Gerando..." : <><Download size={15} aria-hidden="true" /> Baixar backup (.zip)</>}
            </button>
          </form>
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
      )}
    </div>
  );
}
