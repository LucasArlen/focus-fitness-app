import { useState } from "react";
import { adminLogin } from "../api/auth";
import { Eye, EyeOff } from "lucide-react";
import PageHeader from "../components/PageHeader";

export default function Login({ onLogin }) {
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
