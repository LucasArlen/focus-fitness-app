import { useEffect, useState } from "react";
import { LogOut, ShieldAlert } from "lucide-react";
import { getSeguranca } from "../api/auth";
import BackupCard from "../components/BackupCard";
import NotificacoesCard from "../components/NotificacoesCard";
import PageHeader from "../components/PageHeader";
import CredenciaisCard from "../components/CredenciaisCard";
import ContatoCard from "../components/ContatoCard";

/** Aba "Ajustes" do admin: login do admin, notificações, contato, backup e sair. */
export default function AdminAjustes({ onLogout }) {
  const [seg,        setSeg]        = useState(null);   // { usuario, senha_padrao, senha_min }

  function carregarSeguranca() {
    getSeguranca().then(setSeg).catch(() => {});
  }
  useEffect(carregarSeguranca, []);

  return (
    <div className="page">
      <PageHeader titulo="Ajustes" acoes={<span className="admin-badge">Admin</span>} />

      <main className="feed">
        {seg?.senha_padrao && (
          <div className="aviso-seguranca">
            <ShieldAlert size={18} aria-hidden="true" />
            <span>Você ainda usa a <strong>senha padrão</strong>, que está no código público do app. Troque abaixo.</span>
          </div>
        )}

        <CredenciaisCard usuarioAtual={seg?.usuario} senhaMin={seg?.senha_min} onTrocada={carregarSeguranca} />

        <NotificacoesCard />

        <ContatoCard />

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

      </main>
    </div>
  );
}
