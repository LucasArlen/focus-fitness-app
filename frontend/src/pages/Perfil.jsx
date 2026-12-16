import { useEffect, useRef, useState } from "react";
import { getPerfil, updatePerfil, gerarCodigoAcesso } from "../api/aluno";
import { Bell, Camera, Flame, KeyRound, LogOut, Trophy, Share, Smartphone } from "lucide-react";

// ── Detecção de ambiente de instalação ──────────────────────────────────────
const _standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const _isIOS      = /iphone|ipad|ipod/i.test(navigator.userAgent);
const _isIOSSafari = _isIOS && /safari/i.test(navigator.userAgent) && !/crios|fxios|opios|mercury/i.test(navigator.userAgent);

function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null);
  useEffect(() => {
    if (_standalone || _isIOS) return;
    function handler(e) { e.preventDefault(); setPrompt(e); }
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  return [prompt, () => setPrompt(null)];
}
import { ativarPush } from "../api/push";
import Avatar from "../components/Avatar";
import { getEvolucaoAluno } from "../api/ranking";
import PageHeader from "../components/PageHeader";
import { categoria } from "../utils/categorias";
import { comUnidade, melhorValor, valorNumerico } from "../utils/desafio";

const NOTIF_SUPPORTED =
  typeof window !== "undefined" &&
  "Notification" in window &&
  "serviceWorker" in navigator &&
  "PushManager" in window;

function getNotifEstado() {
  if (!NOTIF_SUPPORTED) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied")  return "denied";
  if (localStorage.getItem("notif_dismissed")) return "dismissed";
  return "pending";
}

function comprimirFoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size   = 150;
      const canvas = document.createElement("canvas");
      canvas.width  = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const min = Math.min(img.width, img.height);
      const sx  = (img.width  - min) / 2;
      const sy  = (img.height - min) / 2;
      ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("imagem inválida")); };
    img.src = url;
  });
}

export default function Perfil({ alunoId, frequencia, nome, apelido, foto: fotoSalva, sexo, onSalvarApelido, onSalvarFoto, onTrocarNome, onVoltar, onLogoStart, onLogoEnd }) {
  const [apelidoServidor, setApelidoServidor] = useState(apelido || null);
  const [foto,      setFoto]      = useState(fotoSalva || null);
  const [salvando,  setSalvando]  = useState(false);
  const [fotoAlterada, setFotoAlterada] = useState(false);
  const [erroSalvar,setErroSalvar]= useState("");
  const [notif,     setNotif]     = useState(getNotifEstado);
  const [notifLoad, setNotifLoad] = useState(false);
  const [erroNotif, setErroNotif] = useState("");
  const [evolucao,  setEvolucao]  = useState([]);
  const [codigo,    setCodigo]    = useState(null);   // { codigo, validade_min }
  const [gerandoCodigo, setGerandoCodigo] = useState(false);
  const [erroCodigo, setErroCodigo] = useState("");
  const fileRef = useRef(null);

  async function gerarCodigo() {
    setGerandoCodigo(true);
    setErroCodigo("");
    try {
      const r = await gerarCodigoAcesso();
      setCodigo(r);
      setTimeout(() => setCodigo(null), r.validade_min * 60 * 1000);
    } catch {
      setErroCodigo("Não foi possível gerar o código. Tente novamente.");
    } finally {
      setGerandoCodigo(false);
    }
  }

  useEffect(() => {
    getPerfil()
      .then(p => {
        if (p.apelido) { setApelidoServidor(p.apelido); onSalvarApelido(p.apelido); }
        setFoto(p.foto || null);
        onSalvarFoto?.(p.foto || null);
      })
      .catch(() => {});
    if (nome) {
      getEvolucaoAluno(nome, alunoId).then(setEvolucao).catch(() => {});
    }
  }, [nome, alunoId]);

  async function escolherFoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";                       // permite escolher a mesma foto de novo
    setErroSalvar("");
    try {
      setFoto(await comprimirFoto(file));
      setFotoAlterada(true);
    } catch {
      setErroSalvar("Não foi possível abrir essa imagem. Escolha outra.");
    }
  }

  function cancelarFoto() {
    setFoto(fotoSalva || null);
    setFotoAlterada(false);
    setErroSalvar("");
  }

  function removerFoto() {
    if (window.confirm("Remover sua foto? Nos rankings vai aparecer só a inicial do seu nome.")) salvar("");
  }

  async function salvar(nova) {       // "" remove a foto
    setSalvando(true);
    setErroSalvar("");
    try {
      const r = await updatePerfil({ foto: nova });
      const salva = r?.foto ?? null;          // endereço do arquivo no servidor
      setFoto(salva);
      onSalvarFoto?.(salva);
      setFotoAlterada(false);
    } catch (err) {
      setErroSalvar(err.message || "Erro ao salvar. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  async function ativarNotif() {
    setNotifLoad(true);
    setErroNotif("");
    try {
      const r = await ativarPush();
      if (r !== "granted") { setNotif(r === "denied" ? "denied" : "unsupported"); return; }
      localStorage.removeItem("notif_dismissed");
      setNotif("granted");
    } catch {
      setErroNotif("Não foi possível ativar. Tente de novo.");
    } finally {
      setNotifLoad(false);
    }
  }

  const [installPrompt, clearPrompt] = useInstallPrompt();
  const freq    = frequencia?.mes ?? "—";
  const streak  = frequencia?.treinos_seguidos;

  return (
    <div className="page">
      <PageHeader titulo="Perfil" onVoltar={onVoltar} voltarLabel="Início" onLogoStart={onLogoStart} onLogoEnd={onLogoEnd} />

      <main className="feed">
        {/* ── Foto + nome ── */}
        <div className="perfil-hero">
          <button type="button" className="perfil-avatar-wrap" aria-label={foto ? "Trocar foto" : "Adicionar foto"}
            onClick={() => fileRef.current?.click()}>
            <Avatar foto={foto} nome={nome} tamanho={96} />
            <span className="perfil-avatar-edit"><Camera size={16} aria-hidden="true" /></span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={escolherFoto} />
          <p className="perfil-display-nome">{nome}</p>
          {(apelidoServidor || sexo) && (
            <p className="perfil-hero-sub">
              {[apelidoServidor, sexo && `Ranking ${categoria(sexo)?.ranking.toLowerCase()}`].filter(Boolean).join(" · ")}
            </p>
          )}

          {fotoAlterada ? (
            <div className="form-acoes perfil-foto-acoes">
              <button type="button" className="btn-contorno" onClick={cancelarFoto} disabled={salvando}>Cancelar</button>
              <button type="button" className="btn-publicar" onClick={() => salvar(foto)} disabled={salvando}>
                {salvando ? "Salvando..." : "Salvar foto"}
              </button>
            </div>
          ) : (
            <p className="campo-dica perfil-foto-dica">
              {foto ? "Sua foto aparece nos rankings." : "Coloque uma foto para aparecer nos rankings."}
              {foto && <button type="button" onClick={removerFoto} disabled={salvando}>Remover foto</button>}
            </p>
          )}
          {erroSalvar && <p className="cred-feedback erro" role="alert">{erroSalvar}</p>}
        </div>

        {/* ── Frequência + Streak ── */}
        <div className="perfil-section">
          <div className="perfil-stat-grid">
            <div className="perfil-stat">
              <span className="perfil-stat-val">{freq}</span>
              <span className="perfil-stat-label">{freq === 1 ? "Treino no mês" : "Treinos no mês"}</span>
            </div>
            <div className="perfil-stat">
              <span className="perfil-stat-val">{frequencia?.ano ?? "—"}</span>
              <span className="perfil-stat-label">{frequencia?.ano === 1 ? "Treino no ano" : "Treinos no ano"}</span>
            </div>
            {streak > 0 && (
              <div className="perfil-stat perfil-stat-streak">
                <span className="perfil-stat-val"><Flame size={18} style={{ display:"inline", verticalAlign:"middle" }} /> {streak}</span>
                <span className="perfil-stat-label">{streak === 1 ? "treino seguido" : "treinos seguidos"}</span>
              </div>
            )}
          </div>
        </div>

        {/* ── Notificações ── */}
        {NOTIF_SUPPORTED && (
          <div className="perfil-section">
            <div className="perfil-notif-row">
              <span className="perfil-notif-icon"><Bell size={20} /></span>
              <div style={{ flex: 1 }}>
                <p className="perfil-notif-label">Notificações</p>
                <p className="perfil-notif-sub">
                  {notif === "granted" ? "Você recebe avisos de treino, desafio e recados. Para desligar, use as configurações do celular." :
                   notif === "denied"  ? "Estão bloqueadas. Libere nas configurações do celular ou do navegador." :
                                         "Receba um aviso quando o treino sair."}
                </p>
                {erroNotif && <p className="perfil-acesso-erro" role="alert">{erroNotif}</p>}
              </div>
              {notif === "granted" && <span className="dash-badge ok">Ativadas</span>}
              {(notif === "pending" || notif === "dismissed") && (
                <button className="btn-contorno" onClick={ativarNotif} disabled={notifLoad}>
                  {notifLoad ? "Ativando..." : "Ativar"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Evolução nos desafios ── */}
        {evolucao.length > 0 && (
          <div className="perfil-section">
            <p className="perfil-section-titulo"><Trophy size={18} aria-hidden="true" /> Meus desafios</p>
            <div className="perfil-evolucao-lista">
              {(() => {
                // PR por tipo de desafio (nome do desafio como chave)
                const prPorDesafio = {};
                evolucao.forEach(e => {
                  const v = valorNumerico(e.valor);
                  if (v <= 0) return;
                  const atual = prPorDesafio[e.desafio];
                  prPorDesafio[e.desafio] = atual == null ? v : melhorValor(atual, v, e.menor_melhor);
                });

                return [...evolucao].reverse().slice(0, 10).map((e, i) => {
                  const d     = new Date(e.data + "T12:00:00");
                  const label = d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
                  const isPR  = valorNumerico(e.valor) > 0 && valorNumerico(e.valor) === prPorDesafio[e.desafio];
                  return (
                    <div key={i} className="perfil-evolucao-item">
                      <span className="perfil-evolucao-data">{label}</span>
                      <span className="perfil-evolucao-desafio">{e.desafio}</span>
                      <span className="perfil-evolucao-valor">
                        {comUnidade(e.valor, e.menor_melhor)}
                        {isPR && <span className="perfil-pr-badge">Recorde</span>}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

        {/* ── Instalar app ── */}
        {!_standalone && _isIOSSafari && (
          <div className="perfil-section perfil-install-card">
            <span className="perfil-install-icon"><Smartphone size={22} /></span>
            <div className="perfil-install-texto">
              <p className="perfil-install-titulo">Instalar no iPhone</p>
              <p className="perfil-install-sub">
                No Safari, toque em <Share size={15} aria-label="Compartilhar" style={{ verticalAlign: "-2px" }} /> e depois em <strong>Adicionar à Tela de Início</strong>.
              </p>
            </div>
          </div>
        )}

        {!_standalone && installPrompt && (
          <div className="perfil-section perfil-install-card">
            <span className="perfil-install-icon"><Smartphone size={22} /></span>
            <div className="perfil-install-texto">
              <p className="perfil-install-titulo">Instalar o app</p>
              <p className="perfil-install-sub">Adicione à tela inicial para acesso rápido.</p>
            </div>
            <button className="perfil-install-btn" onClick={async () => {
              installPrompt.prompt();
              await installPrompt.userChoice;
              clearPrompt();
            }}>
              Instalar
            </button>
          </div>
        )}

        {/* ── Entrar em outro celular ── */}
        <div className="perfil-section perfil-acesso">
          <p className="perfil-section-titulo">
            <KeyRound size={18} aria-hidden="true" /> Entrar em outro celular
          </p>
          {codigo ? (
            <div className="perfil-acesso-codigo-wrap">
              <span className="perfil-acesso-codigo">{codigo.codigo.replace(/(\d{3})(\d{3})/, "$1 $2")}</span>
              <span className="perfil-acesso-sub">
                Digite no outro celular. Vale por {codigo.validade_min} minutos e só uma vez.
              </span>
            </div>
          ) : (
            <>
              <p className="perfil-acesso-sub">
                Gere um código e digite no outro celular, junto com o seu nome.
              </p>
              <button className="btn-contorno" onClick={gerarCodigo} disabled={gerandoCodigo}>
                {gerandoCodigo ? "Gerando..." : "Gerar código"}
              </button>
            </>
          )}
          {erroCodigo && <p className="perfil-acesso-erro">{erroCodigo}</p>}
        </div>

        {/* ── Trocar conta ── */}
        <button className="perfil-danger-btn" onClick={() => {
          if (window.confirm("Sair desta conta neste celular?\n\nPara voltar depois, você vai precisar de um código de acesso (gerado em outro celular seu ou pelo instrutor).")) {
            onTrocarNome();
          }
        }}>
          <LogOut size={16} aria-hidden="true" /> Sair desta conta
        </button>

      </main>
    </div>
  );
}
