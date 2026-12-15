import { useState } from "react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { prepararLancamento } from "../api/auth";

export default function LancamentoCard({ onLiberado }) {
  const [aberto, setAberto] = useState(false);
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [rodando, setRodando] = useState(false);
  const [erro, setErro] = useState("");
  const pronto = senha && confirmacao.trim() === "LIBERAR" && !rodando;

  function alternar() {
    setSenha("");
    setConfirmacao("");
    setErro("");
    setAberto(!aberto);
  }

  async function liberar(e) {
    e.preventDefault();
    if (!pronto) return;
    setRodando(true);
    setErro("");
    try {
      const resultado = await prepararLancamento(senha, confirmacao.trim());
      onLiberado(resultado);
    } catch (err) {
      setSenha("");
      setRodando(false);
      setErro(err.status === 0 || err.status >= 500
        ? "Não foi possível confirmar a conclusão. Confira o painel antes de tentar novamente."
        : err.message || "Não foi possível preparar o app.");
    }
  }

  return (
    <section className={aberto ? "dash-card lancamento-card" : "dash-card lancamento-card backup-recolhido"}>
      <button type="button" className="dash-card-header backup-cabecalho" onClick={alternar}
        aria-expanded={aberto} disabled={rodando}>
        <span className="dash-card-icon"><TriangleAlert size={18} aria-hidden="true" /></span>
        <span className="dash-card-titulo">
          Liberar o app
          <span className="backup-resumo">Apaga todos os alunos e treinos antes do lançamento</span>
        </span>
        <ChevronDown size={18} className={aberto ? "backup-seta aberta" : "backup-seta"} aria-hidden="true" />
      </button>
      {aberto && (
        <form className="ajustes-corpo" onSubmit={liberar} aria-busy={rodando}>
          <p className="lancamento-alerta">A limpeza também apaga dados reais. Use apenas antes de receber os alunos.</p>
          <ul className="lancamento-lista">
            <li>Primeiro, o servidor salva um backup do banco e das fotos.</li>
            <li>Remove alunos, treinos, desafios, pontuações, presenças, avisos, fotos, reações, confirmações e inscrições de notificações.</li>
            <li>Mantém o usuário e a senha do admin e o banco de exercícios.</li>
            <li>Substitui o convite e as chaves de login e notificação. O QR antigo deixa de funcionar e todos precisam entrar de novo.</li>
          </ul>
          <label>Senha do admin
            <input className="cred-input" type="password" value={senha} autoComplete="current-password"
              onChange={e => { setSenha(e.target.value); setErro(""); }} required disabled={rodando} />
          </label>
          <label>Digite <strong>LIBERAR</strong> para confirmar
            <input className="cred-input" value={confirmacao} autoCapitalize="characters" autoComplete="off"
              onChange={e => setConfirmacao(e.target.value)} required disabled={rodando} />
          </label>
          {erro && <p role="alert" className="cred-feedback erro">{erro}</p>}
          <button type="submit" className="perfil-danger-btn" disabled={!pronto}>
            {rodando ? "Preparando…" : "Apagar dados e liberar o app"}
          </button>
        </form>
      )}
    </section>
  );
}
