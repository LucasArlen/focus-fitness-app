import { useCallback, useRef, useState } from "react";
import { cadastrarAluno } from "../api/aluno";
import QrScanner from "./QrScanner";
import InstallBanner from "./InstallBanner";
import useFecharNoVoltar from "../hooks/useFecharNoVoltar";
import { CircleCheck, QrCode } from "lucide-react";

/** Lê ?c= da URL e limpa o parâmetro sem recarregar a página. */
function lerCodigoConvite() {
  const params = new URLSearchParams(window.location.search);
  const code   = params.get("c") || "";
  if (code) {
    params.delete("c");
    const nova = window.location.pathname + (params.toString() ? "?" + params : "");
    window.history.replaceState(window.history.state, "", nova);
    localStorage.setItem("invite_code", code);
  }
  return code || localStorage.getItem("invite_code") || "";
}

export default function Onboarding({ onConfirm, onAdmin }) {
  const [nome, setNome]               = useState("");
  const [codigoDigitado, setCodigoDig]= useState("");
  const [erro, setErro]               = useState("");
  const [salvando, setSalvando]       = useState(false);
  const [qrAberto, setQrAberto]       = useState(false);
  const [inviteCode, setInviteCode]   = useState(() => lerCodigoConvite());
  // Nome já tem dono → precisa do código de acesso gerado no outro celular ou pelo instrutor
  const [precisaCodigo, setPrecisaCodigo] = useState(false);
  const [codigoAcesso, setCodigoAcesso]   = useState("");
  const adminTimer = useRef(null);
  useFecharNoVoltar(qrAberto, () => setQrAberto(false));

  const codigoEfetivo = inviteCode || codigoDigitado.trim();

  const handleScan = useCallback((texto) => {
    setQrAberto(false);
    let code = "";
    try {
      code = new URL(texto).searchParams.get("c") || "";
    } catch {
      // QR só com o código (sem link)
      if (/^[\w-]{4,32}$/.test(texto.trim())) code = texto.trim();
    }
    if (code) {
      localStorage.setItem("invite_code", code);
      setInviteCode(code);
      setErro("");
    }
  }, []);

  function logoStart(e) {
    e.preventDefault();
    adminTimer.current = setTimeout(() => onAdmin?.(), 1500);
  }
  function logoEnd() { clearTimeout(adminTimer.current); }

  async function handleSubmit(e) {
    e.preventDefault();
    if (nome.trim().length < 2) return;
    if (!codigoEfetivo) {
      setErro("Digite o código do convite ou leia o QR code.");
      return;
    }
    if (precisaCodigo && codigoAcesso.length !== 6) {
      setErro("Digite os 6 números do código de acesso.");
      return;
    }
    setSalvando(true);
    setErro("");
    try {
      const res = await cadastrarAluno(nome.trim(), codigoEfetivo, precisaCodigo ? codigoAcesso : undefined);
      localStorage.setItem("invite_code", codigoEfetivo);
      onConfirm(res);
    } catch (err) {
      const msg = err.message;
      if (err.status === 409) {
        setPrecisaCodigo(true);
      } else if (msg.includes("acesso")) {
        setErro("Código incorreto ou expirado. Confira os números ou gere um novo.");
        setCodigoAcesso("");
      } else if (msg.includes("convite") || msg.includes("QR")) {
        // O convite salvo/digitado não vale mais (ex.: o instrutor gerou um novo).
        // Descarta para não repetir o erro e pede o convite atual.
        localStorage.removeItem("invite_code");
        setInviteCode("");
        setCodigoDig("");
        setErro("Esse convite não vale mais. Peça o código ou o QR code novo ao instrutor.");
      } else {
        setErro("Algo deu errado. Tente novamente.");
      }
    } finally {
      setSalvando(false);
    }
  }

  if (qrAberto) {
    return <QrScanner onScan={handleScan} onClose={() => setQrAberto(false)} />;
  }

  function trocarConvite() {
    setInviteCode("");
    localStorage.removeItem("invite_code");
  }

  return (
    <div className="onboarding-overlay">
      <div className="onboarding-inner">
        <header className="onboarding-topo">
          <div className="onboarding-marca" style={{ userSelect: "none" }}
            onMouseDown={logoStart} onMouseUp={logoEnd}
            onMouseLeave={logoEnd} onTouchStart={logoStart} onTouchEnd={logoEnd}>
            <img src="/android/launchericon-192x192.png" alt="Focus Fitness" width="96" height="96" draggable="false" />
          </div>
          <h1 className="onboarding-titulo">Entrar no app</h1>
          <p className="onboarding-sub">Treino do dia, desafios e avisos da academia.</p>
        </header>

        <InstallBanner entrada />

        <form className="onboarding-form" onSubmit={handleSubmit}>
          <label className="campo">
            <span className="campo-rotulo">Nome e sobrenome</span>
            <input
              className="cred-input"
              placeholder="Ex.: Ana Souza"
              value={nome}
              onChange={e => {
                setNome(e.target.value);
                if (precisaCodigo) { setPrecisaCodigo(false); setCodigoAcesso(""); setErro(""); }
              }}
              maxLength={40}
              autoComplete="name"
              autoCapitalize="words"
            />
          </label>

          {inviteCode ? (
            <div className="campo">
              <span className="campo-rotulo">Convite da academia</span>
              <div className="onboarding-convite-ok">
                <span><CircleCheck size={16} aria-hidden="true" /> Convite recebido</span>
                <button type="button" onClick={trocarConvite}>Trocar</button>
              </div>
            </div>
          ) : (
            <div className="campo">
              <label className="campo-rotulo" htmlFor="convite">Convite da academia</label>
              <div className="onboarding-convite">
                <input
                  id="convite"
                  className="cred-input"
                  placeholder="Código"
                  value={codigoDigitado}
                  onChange={e => setCodigoDig(e.target.value.trim())}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby="convite-dica"
                />
                <button type="button" className="btn-contorno" onClick={() => setQrAberto(true)}>
                  <QrCode size={18} aria-hidden="true" /> Ler QR code
                </button>
              </div>
              <span className="campo-dica" id="convite-dica">Peça o código ou o QR code ao instrutor.</span>
            </div>
          )}

          {/* Nome já cadastrado em outro celular */}
          {precisaCodigo && (
            <div className="onboarding-acesso">
              <p className="onboarding-acesso-titulo"><strong>{nome.trim()}</strong> já tem cadastro</p>
              <label className="campo">
                <span className="campo-rotulo">Código de acesso</span>
                <input
                  className="cred-input onboarding-acesso-input"
                  placeholder="000000"
                  value={codigoAcesso}
                  onChange={e => setCodigoAcesso(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                />
              </label>
              <p className="campo-dica">
                <strong>É você?</strong> Peça o código ao instrutor ou gere no celular antigo, em Perfil, Entrar em outro celular.
              </p>
              <p className="campo-dica"><strong>Não é você?</strong> Escreva seu nome com outro sobrenome.</p>
            </div>
          )}

          {erro && <p className="onboarding-erro" role="alert">{erro}</p>}

          <button
            className="btn-publicar onboarding-btn"
            type="submit"
            disabled={nome.trim().length < 2 || !codigoEfetivo || salvando || (precisaCodigo && codigoAcesso.length !== 6)}
          >
            {salvando ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
