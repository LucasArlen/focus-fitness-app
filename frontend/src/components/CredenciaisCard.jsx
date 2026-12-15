import { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { apiFetch } from "../api/client";

/** Troca de usuário e senha do admin (aba Ajustes). */
export default function CredenciaisCard() {
  const [credUser,   setCredUser]   = useState("");
  const [credPass,   setCredPass]   = useState("");
  const [credStatus, setCredStatus] = useState(null); // "ok" | "erro" | null
  const [verSenha,   setVerSenha]   = useState(false);
  const [salvando,   setSalvando]   = useState(false);

  async function salvar() {
    setSalvando(true);
    try {
      await apiFetch("/admin/credenciais", { method: "PUT", body: JSON.stringify({ username: credUser, password: credPass }) });
      setCredStatus("ok");
      setCredUser(""); setCredPass("");
    } catch { setCredStatus("erro"); }
    finally { setSalvando(false); }
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><KeyRound size={18} /></span>
        <span className="dash-card-titulo">Login do admin</span>
      </div>

      <div className="ajustes-corpo">
        <p className="ajustes-sub">Troque o usuário e a senha usados para entrar no admin.</p>
        <input
          className="cred-input"
          type="text"
          placeholder="Novo usuário"
          value={credUser}
          onChange={e => { setCredUser(e.target.value); setCredStatus(null); }}
          autoComplete="off"
        />
        <div className="input-senha-wrap">
          <input
            className="cred-input"
            type={verSenha ? "text" : "password"}
            placeholder="Nova senha"
            value={credPass}
            onChange={e => { setCredPass(e.target.value); setCredStatus(null); }}
            autoComplete="new-password"
          />
          <button type="button" className="btn-ver-senha" onClick={() => setVerSenha(v => !v)}>
            {verSenha ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        {credStatus === "ok"   && <p className="cred-feedback ok">✓ Salvo! Use as novas credenciais no próximo login.</p>}
        {credStatus === "erro" && <p className="cred-feedback erro">✗ Erro ao salvar. Tente novamente.</p>}
        <button className="dash-action-btn" disabled={!credUser.trim() || !credPass.trim() || salvando} onClick={salvar}>
          {salvando ? "Salvando..." : "Salvar credenciais"}
        </button>
      </div>
    </div>
  );
}
