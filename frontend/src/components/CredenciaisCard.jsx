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

  async function salvar(e) {
    e.preventDefault();
    if (!pronto) return;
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

  const campoSenha = (rotulo, valor, setValor, autoComplete, dica) => (
    <label className="campo">
      <span className="campo-rotulo">{rotulo}</span>
      <div className="input-senha-wrap">
        <input
          className="cred-input"
          type={verSenha ? "text" : "password"}
          value={valor}
          onChange={e => { setValor(e.target.value); setStatus(null); }}
          autoComplete={autoComplete}
        />
        <button type="button" className="btn-ver-senha" aria-label={verSenha ? "Esconder senha" : "Mostrar senha"} onClick={() => setVerSenha(v => !v)}>
          {verSenha ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
      {dica && <span className="campo-dica">{dica}</span>}
    </label>
  );

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><KeyRound size={18} /></span>
        <span className="dash-card-titulo">Login do admin</span>
      </div>

      <form className="ajustes-corpo" onSubmit={salvar}>
        <p className="ajustes-sub">Ao trocar a senha, o admin sai dos outros aparelhos.</p>
        <label className="campo">
          <span className="campo-rotulo">Usuário</span>
          <input className="cred-input" type="text" autoComplete="username" autoCapitalize="none"
            placeholder={usuarioAtual || "admin"} value={credUser}
            onChange={e => { setCredUser(e.target.value); setStatus(null); }} />
          <span className="campo-dica">Deixe vazio para manter o atual.</span>
        </label>
        {campoSenha("Senha atual", senhaAtual, setSenhaAtual, "current-password")}
        {campoSenha("Senha nova", credPass, setCredPass, "new-password",
          credPass && credPass.length < senhaMin
            ? `Faltam ${senhaMin - credPass.length} caracteres.`
            : `Pelo menos ${senhaMin} caracteres.`)}
        {status && <p role="status" className={`cred-feedback ${status.tipo}`}>{status.msg}</p>}
        <button type="submit" className="btn-publicar" disabled={!pronto}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </form>
    </div>
  );
}
