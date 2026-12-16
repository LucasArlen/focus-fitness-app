import { useCallback, useRef, useState } from "react";
import { cadastrarAluno } from "../api/aluno";
import QrScanner from "./QrScanner";
import Opcoes from "./Opcoes";
import { CATEGORIAS } from "../utils/categorias";
import { Hand, CircleCheck, Camera } from "lucide-react";

/** Lê ?c= da URL e limpa o parâmetro sem recarregar a página. */
function lerCodigoConvite() {
  const params = new URLSearchParams(window.location.search);
  const code   = params.get("c") || "";
  if (code) {
    params.delete("c");
    const nova = window.location.pathname + (params.toString() ? "?" + params : "");
    window.history.replaceState({}, "", nova);
    localStorage.setItem("invite_code", code);
  }
  return code || localStorage.getItem("invite_code") || "";
}

export default function Onboarding({ onConfirm, onAdmin }) {
  const [nome, setNome]               = useState("");
  const [sexo, setSexo]               = useState(null);   // treino e ranking que o aluno segue
  const [codigoDigitado, setCodigoDig]= useState("");
  const [erro, setErro]               = useState("");
  const [salvando, setSalvando]       = useState(false);
  const [qrAberto, setQrAberto]       = useState(false);
  const [inviteCode, setInviteCode]   = useState(() => lerCodigoConvite());
  // Nome já tem dono → precisa do código de acesso gerado no outro celular ou pelo instrutor
  const [precisaCodigo, setPrecisaCodigo] = useState(false);
  const [codigoAcesso, setCodigoAcesso]   = useState("");
  const adminTimer = useRef(null);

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
      setErro("Escaneie o QR code, use o link compartilhado ou digite o código.");
      return;
    }
    if (precisaCodigo && codigoAcesso.length !== 6) {
      setErro("Digite os 6 números do código de acesso.");
      return;
    }
    setSalvando(true);
    setErro("");
    try {
      const res = await cadastrarAluno(nome.trim(), codigoEfetivo, precisaCodigo ? codigoAcesso : undefined, sexo);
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
        setErro("Esse convite não vale mais. Escaneie o QR code atual da academia ou digite o código novo (peça ao instrutor).");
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

  return (
    <div className="onboarding-overlay">
      <div className="onboarding-inner">
        <div
          className="onboarding-logo"
          onMouseDown={logoStart} onMouseUp={logoEnd}
          onMouseLeave={logoEnd} onTouchStart={logoStart} onTouchEnd={logoEnd}
          style={{ userSelect: "none" }}
        >Focus Fitness</div>

        <div className="onboarding-body">
          <span className="onboarding-icon"><Hand size="1em" aria-hidden="true" /></span>
          <h1 className="onboarding-titulo">Bem-vindo!</h1>
          <p className="onboarding-sub">Como você quer ser chamado no ranking?</p>

          <form className="onboarding-form" onSubmit={handleSubmit}>
            {/* Nome */}
            <input
              className="onboarding-input"
              placeholder="Seu nome completo"
              value={nome}
              onChange={e => {
                setNome(e.target.value);
                if (precisaCodigo) { setPrecisaCodigo(false); setCodigoAcesso(""); setErro(""); }
              }}
              autoFocus
              maxLength={40}
              autoComplete="off"
              autoCapitalize="words"
            />

            {/* Categoria: treino e ranking */}
            <div className="onboarding-categoria">
              <p className="onboarding-acesso-sub">Qual treino e ranking você segue?</p>
              <Opcoes rotulo="Categoria" valor={sexo} onEscolher={setSexo}
                opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
            </div>

            {/* Código de acesso */}
            {inviteCode ? (
              <div className="onboarding-codigo-ok">
                <span><CircleCheck size={15} aria-hidden="true" /> Convite da academia salvo</span>
                <button type="button" className="onboarding-trocar-codigo"
                  onClick={() => { setInviteCode(""); localStorage.removeItem("invite_code"); }}>
                  Trocar
                </button>
              </div>
            ) : (
              <div className="onboarding-codigo-wrap">
                <button type="button" className="onboarding-qr-btn" onClick={() => setQrAberto(true)}>
                  <Camera size={16} aria-hidden="true" /> Escanear QR code
                </button>
                <div className="onboarding-ou"><span />ou<span /></div>
                <input
                  className="onboarding-input onboarding-codigo-input"
                  placeholder="Ou digite o código (ex.: ABC 234)"
                  value={codigoDigitado}
                  onChange={e => setCodigoDig(e.target.value.trim())}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                />
              </div>
            )}

            {/* Código de acesso: nome já cadastrado em outro celular */}
            {precisaCodigo && (
              <div className="onboarding-acesso">
                <p className="onboarding-acesso-titulo">
                  <strong>{nome.trim()}</strong> já tem cadastro
                </p>
                <p className="onboarding-acesso-sub">
                  Para entrar neste celular, digite o código de acesso.
                  Gere no app do seu celular antigo (Perfil → Entrar em outro celular)
                  ou peça ao instrutor.
                </p>
                <input
                  className="onboarding-input onboarding-acesso-input"
                  placeholder="000000"
                  value={codigoAcesso}
                  onChange={e => setCodigoAcesso(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                />
                <p className="onboarding-acesso-sub">
                  Não é você? Use outro nome (ex.: com sobrenome).
                </p>
              </div>
            )}

            {erro && <p className="onboarding-erro">{erro}</p>}

            <button
              className="btn-publicar onboarding-btn"
              type="submit"
              disabled={nome.trim().length < 2 || !sexo || !codigoEfetivo || salvando || (precisaCodigo && codigoAcesso.length !== 6)}
            >
              {salvando ? "Entrando..." : "Entrar →"}
            </button>
          </form>
        </div>

        <p className="onboarding-hint">Seu nome aparece no ranking dos desafios.</p>
      </div>
    </div>
  );
}
