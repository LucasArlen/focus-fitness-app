import { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { alterarCredenciais } from "../api/auth";

/** Troca de usuário e senha do admin (aba Ajustes). Exige a senha atual. */
export default function CredenciaisCard({ usuarioAtual, senhaMin = 8, onTrocada }) {
  const [senhaAtual, setSenhaAtual] = useState("");
  const [credUser,   setCredUser]   = useState("");
  const [credPass,   setCredPass]   = useState("");
  const [status,     setStatus]     = useState(null); // { tipo: "ok" | "erro", msg }
  const [verSenha,   setVerSenha]   = useState(false);
  const [salvando,   setSalvando]   = useState(false);

  const usuario = credUser.trim() || usuarioAtual || "";
  const pronto  = senhaAtual && usuario && credPass.length >= senhaMin && !salvando;

  async function salvar() {
    setSalvando(true);
    setStatus(null);
    try {
      const r = await alterarCredenciais(senhaAtual, usuario, credPass);
      localStorage.setItem("token", r.access_token);   // este aparelho continua logado
      setStatus({ tipo: "ok", msg: "✓ Salvo! Os outros aparelhos saíram do admin." });
      setSenhaAtual(""); setCredUser(""); setCredPass("");
      onTrocada?.();
    } catch (err) {
      setStatus({ tipo: "erro", msg: `✗ ${err.message || "Erro ao salvar. Tente novamente."}` });
    } finally {
      setSalvando(false);
    }
  }

  const campoSenha = (placeholder, valor, setValor, autoComplete) => (
    <div className="input-senha-wrap">
      <input
        className="cred-input"
        type={verSenha ? "text" : "password"}
        placeholder={placeholder}
        value={valor}
        onChange={e => { setValor(e.target.value); setStatus(null); }}
        autoComplete={autoComplete}
      />
      <button type="button" className="btn-ver-senha" onClick={() => setVerSenha(v => !v)}>
        {verSenha ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><KeyRound size={18} /></span>
        <span className="dash-card-titulo">Login do admin</span>
      </div>

      <div className="ajustes-corpo">
        <p className="ajustes-sub">
          Usuário atual: <strong>{usuarioAtual || "—"}</strong>. Ao trocar a senha, o admin sai dos outros aparelhos.
        </p>
        {campoSenha("Senha atual", senhaAtual, setSenhaAtual, "current-password")}
        <input
          className="cred-input"
          type="text"
          placeholder={`Novo usuário (deixe vazio para manter "${usuarioAtual || "admin"}")`}
          value={credUser}
          onChange={e => { setCredUser(e.target.value); setStatus(null); }}
          autoComplete="off"
        />
        {campoSenha(`Nova senha (mínimo ${senhaMin} caracteres)`, credPass, setCredPass, "new-password")}
        {credPass && credPass.length < senhaMin && (
          <p className="cred-feedback erro">Faltam {senhaMin - credPass.length} caracteres.</p>
        )}
        {status && <p className={`cred-feedback ${status.tipo}`}>{status.msg}</p>}
        <button className="dash-action-btn" disabled={!pronto} onClick={salvar}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </div>
  );
}
