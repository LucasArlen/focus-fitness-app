import { useState } from "react";
import { adminLogin } from "../api/auth";
import { Eye, EyeOff } from "lucide-react";
import PageHeader from "../components/PageHeader";

export default function Login({ onLogin, lancamento }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [verSenha,   setVerSenha]   = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setErro("");
    setCarregando(true);
    try {
      const data = await adminLogin(username, password);
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("role", data.role);
      onLogin(data.role);
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="page">
      <PageHeader titulo="Acesso admin" />

      <main className="feed">
        {lancamento && (
          <section className="dash-card" role="status">
            <div className="dash-card-header">
              <strong className="dash-card-titulo">Preparação concluída</strong>
            </div>
            <div className="ajustes-corpo">
              <p className="ajustes-sub">
                O backup foi salvo no servidor. O banco de exercícios foi mantido.
                Foram removidos {lancamento.apagados.alunos} registros de alunos e {lancamento.apagados.treinos} de treinos.
              </p>
              {lancamento.fotos_pendentes > 0 && (
                <p className="cred-feedback erro">Ainda há {lancamento.fotos_pendentes} foto(s) para remover no servidor.</p>
              )}
              <p className="ajustes-sub">
                Entre novamente e acesse <strong>Alunos → Salvar QR</strong> para compartilhar o novo convite.
              </p>
            </div>
          </section>
        )}
        <div className="bloco-card login-card">
          <form className="login-form" onSubmit={entrar}>
            <label className="campo">
              <span className="campo-rotulo">Usuário</span>
              <input
                className="cred-input"
                autoCapitalize="none"
                value={username}
                onChange={e => setUsername(e.target.value)}
                autoComplete="username"
              />
            </label>
            <label className="campo">
              <span className="campo-rotulo">Senha</span>
              <div className="input-senha-wrap">
                <input
                  className="cred-input"
                  type={verSenha ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <button type="button" className="btn-ver-senha" aria-label={verSenha ? "Esconder senha" : "Mostrar senha"} onClick={() => setVerSenha(v => !v)}>
                  {verSenha ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
            {erro && <p className="login-erro">{erro}</p>}
            <button className="btn-publicar" type="submit" disabled={carregando}>
              {carregando ? "Entrando..." : "Entrar"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
