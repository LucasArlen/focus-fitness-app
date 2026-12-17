import { useEffect, useState } from "react";
import { Download, Link2, RotateCcw, Share2, TriangleAlert } from "lucide-react";
import { criarQrConvite, TAMANHO_QR } from "../utils/qrConvite";
import { getInvite, regenerarConvite } from "../api/invite";

/** Mensagem pronta para o WhatsApp. O código vai junto porque o iPhone pede de novo depois de instalar. */
const mensagemConvite = (url, codigo) => `*A Focus Fitness agora tem app!* 💪

Treino do dia, desafios, ranking e avisos da academia no seu celular.

Para entrar:
1. Abra o link: ${url}
2. Escreva seu nome e sobrenome e toque em Entrar
3. Toque em Instalar no aviso que aparece (não precisa de loja)

No iPhone, abra pelo Safari e instale antes de entrar. O app mostra como.

Se pedir o convite, o código é *${codigo}*`;

/** Convite de novos alunos: QR, código, compartilhar e gerar novo (aba Alunos do admin). */
export default function ConviteCard() {
  const [convite, setConvite] = useState(null);
  const [regenerando, setRegenerando] = useState(false);
  const [confirmarRegen, setConfirmarRegen] = useState(false);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [linkCopiado, setLinkCopiado] = useState(false);

  function mostrarConvite({ code }) {
    const url = new URL("/", window.location.origin);
    url.searchParams.set("c", code);
    let png = null;
    try {
      png = criarQrConvite(url.href);
    } catch {
      // O código digitável e o link continuam úteis se o navegador não gerar o PNG.
    }
    setConvite({ code, url: url.href, png });
  }

  useEffect(() => {
    let ativo = true;
    getInvite()
      .then(dados => { if (ativo) mostrarConvite(dados); })
      .catch(() => { if (ativo) setErro("Não foi possível carregar o convite."); });
    return () => { ativo = false; };
  }, []);

  async function regenerar(e) {
    e.preventDefault();
    if (regenerando || !senha) return;
    setRegenerando(true);
    setErro("");
    try {
      mostrarConvite(await regenerarConvite(senha));
      setLinkCopiado(false);
      setConfirmarRegen(false);
      setAviso("Convite atualizado. Substitua o QR impresso pelo novo.");
    } catch (err) {
      if (err.status === 0 || err.status >= 500) {
        // A resposta pode ter se perdido depois de a troca ter sido gravada.
        setConvite(null);
        setErro("Não foi possível confirmar a troca. Consulte o convite atual antes de imprimir.");
      } else {
        setErro(err.status === 403 ? "Senha incorreta. O convite continua válido." : err.message);
      }
    } finally {
      setSenha("");
      setRegenerando(false);
    }
  }

  if (!convite) {
    return (
      <div className="dash-card convite-estado" role="status">
        {erro || "Carregando convite…"}
        {erro && <button className="invite-qr-btn" onClick={() => {
          setErro("");
          getInvite().then(mostrarConvite).catch(() => setErro("Não foi possível carregar o convite."));
        }}>Consultar convite</button>}
      </div>
    );
  }

  const { code: inviteCode, url: inviteUrl, png } = convite;
  const codigoVisivel = /^[A-Z0-9]{6}$/.test(inviteCode) ? `${inviteCode.slice(0, 3)} ${inviteCode.slice(3)}` : inviteCode;

  async function compartilharConvite() {
    const texto = mensagemConvite(inviteUrl, inviteCode);
    try {
      await navigator.share({ text: texto });   // sem `url`: o link já está no texto
    } catch (err) {
      if (err.name === "AbortError") return;    // a pessoa fechou sem enviar
      try {
        await navigator.clipboard.writeText(texto);
        setLinkCopiado(true);
        setTimeout(() => setLinkCopiado(false), 2500);
      } catch { /* silencioso */ }
    }
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <span className="dash-card-icon"><Link2 size={18} /></span>
        <span className="dash-card-titulo">Convite de novos alunos</span>
        <span className="dash-badge ok">Ativo</span>
      </div>

      {png ? (
        <div className="dash-qr-wrap">
          <img className="dash-qr-img" src={png} alt="QR Code de convite para novos alunos" />
        </div>
      ) : (
        <p className="invite-regen-aviso" role="alert">Não foi possível gerar a imagem. Use o código ou compartilhe o link.</p>
      )}

      <div className="dash-invite-code">
        <span className="dash-invite-label">Código</span>
        <code className="dash-invite-valor">{codigoVisivel}</code>
      </div>

      {aviso && <p className="convite-aviso" role="status">{aviso}</p>}
      {!confirmarRegen ? (
        <>
          <div className="invite-qr-actions">
            <button className="invite-qr-btn" onClick={compartilharConvite}>
              {linkCopiado ? "✓ Mensagem copiada" : <><Share2 size={14} aria-hidden="true" /> Enviar convite</>}
            </button>
            {png && (
              <a className="invite-qr-btn" href={png} download="focus-fitness-qr.png">
                <Download size={14} aria-hidden="true" /> Salvar QR
              </a>
            )}
          </div>
          {png && <p className="convite-impressao">PNG para impressão · {TAMANHO_QR} × {TAMANHO_QR} px</p>}
          <button className="invite-toggle-qr" onClick={() => { setConfirmarRegen(true); setAviso(""); }}>
            <RotateCcw size={13} aria-hidden="true" /> Gerar novo código
          </button>
        </>
      ) : (
        <form className="invite-regen-confirm" onSubmit={regenerar} aria-busy={regenerando}>
          <p className="invite-regen-aviso">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>O link e o QR atuais param de funcionar, inclusive o impresso na academia. Se quer só outra cópia, cancele e use Salvar QR.</span>
          </p>
          <label className="campo">
            <span className="campo-rotulo">Senha do admin</span>
            <input type="password" className="cred-input" autoComplete="current-password"
              value={senha} disabled={regenerando} required
              onChange={e => { setSenha(e.target.value); setErro(""); }} />
          </label>
          {erro && <p role="alert" className="cred-feedback erro">{erro}</p>}
          <div className="form-acoes">
            <button type="button" className="btn-contorno" disabled={regenerando}
              onClick={() => { setConfirmarRegen(false); setSenha(""); setErro(""); }}>
              Cancelar
            </button>
            <button type="submit" className="btn-contorno perigo" disabled={regenerando || !senha}>
              {regenerando ? "Trocando…" : "Trocar código"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
