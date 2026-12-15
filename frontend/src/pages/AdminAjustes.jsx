import { useEffect, useState } from "react";
import { FlaskConical, LogOut, ShieldAlert, Users } from "lucide-react";
import { getSeguranca } from "../api/auth";
import BackupCard from "../components/BackupCard";
import NotificacoesCard from "../components/NotificacoesCard";
import LancamentoCard from "../components/LancamentoCard";
import { apiFetch } from "../api/client";
import PageHeader from "../components/PageHeader";
import CredenciaisCard from "../components/CredenciaisCard";

// "Popular alunos de teste" cria alunos fictícios no banco: só aparece rodando no computador.
const AMBIENTE_LOCAL = ["localhost", "127.0.0.1"].includes(window.location.hostname);

/** Aba "Ajustes" do admin: login do admin, sair e ferramentas de teste. */
export default function AdminAjustes({ onLogout, onLiberado }) {
  const [seedando,   setSeedando]   = useState(false);
  const [seedStatus, setSeedStatus] = useState(null);
  const [seg,        setSeg]        = useState(null);   // { usuario, senha_padrao, senha_min }

  function carregarSeguranca() {
    getSeguranca().then(setSeg).catch(() => {});
  }
  useEffect(carregarSeguranca, []);

  async function popular() {
    setSeedando(true); setSeedStatus(null);
    try {
      const r = await apiFetch("/admin/seed", { method: "POST" });
      setSeedStatus(r.criados > 0 ? `✓ ${r.criados} alunos criados` : "Alunos já existem");
    } catch { setSeedStatus("Erro ao criar alunos"); }
    finally { setSeedando(false); }
  }

  return (
    <div className="page">
      <PageHeader titulo="Ajustes" acoes={<span className="admin-badge">Admin</span>} />

      <main className="feed">
        {seg?.senha_padrao && (
          <div className="aviso-seguranca">
            <ShieldAlert size={18} aria-hidden="true" />
            <span>Você ainda usa a <strong>senha padrão</strong>, que está no código público do app. Troque abaixo antes de liberar o app.</span>
          </div>
        )}

        <CredenciaisCard usuarioAtual={seg?.usuario} senhaMin={seg?.senha_min} onTrocada={carregarSeguranca} />

        <NotificacoesCard />

        <BackupCard />

        <div className="dash-card">
          <div className="dash-card-header">
            <span className="dash-card-icon"><LogOut size={18} /></span>
            <span className="dash-card-titulo">Sessão</span>
          </div>
          <div className="ajustes-corpo">
            <p className="ajustes-sub">Sai do admin neste celular. Para voltar, segure o logo e entre com usuário e senha.</p>
            <button className="perfil-danger-btn" onClick={onLogout}>Sair do admin</button>
          </div>
        </div>

        {AMBIENTE_LOCAL && (
          <div className="dash-card">
            <div className="dash-card-header">
              <span className="dash-card-icon"><FlaskConical size={18} /></span>
              <span className="dash-card-titulo">Ferramentas de teste</span>
              <span className="dash-badge aberto">Só local</span>
            </div>
            <div className="ajustes-corpo">
              <p className="ajustes-sub">Aparece só rodando no computador. Cria alunos fictícios no banco local.</p>
              <button className="dash-seed-btn" onClick={popular} disabled={seedando}>
                {seedando ? "Criando..." : <><Users size={14} aria-hidden="true" /> Criar alunos de teste</>}
              </button>
              {seedStatus && <p className="dash-seed-status">{seedStatus}</p>}
            </div>
          </div>
        )}
        <LancamentoCard onLiberado={onLiberado} />
      </main>
    </div>
  );
}
