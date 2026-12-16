import { useEffect, useState } from "react";
import { getTreinoAmanha, getTreinoHoje, getTreinoUltimo } from "../api/treino";
import useStatusAcademia from "../utils/useStatusAcademia";
import { getPresencas } from "../api/presenca";
import BlocoCard from "../components/BlocoCard";
import useReacoes from "../hooks/useReacoes";
import SugestaoCard from "../components/SugestaoCard";
import { getVapidKey, subscribePush, urlBase64ToUint8Array } from "../api/push";
import { Bell, Users, Hourglass, Coffee, CalendarDays, ChevronDown, ChevronRight, Trophy, WifiOff, X } from "lucide-react";
import { capitalizar } from "../utils/texto";
import { dataDaquiA } from "../utils/data";
import Icone from "../components/Icone";
import { STATUS_ICONE } from "../utils/icones";
import PageHeader from "../components/PageHeader";
import Opcoes from "../components/Opcoes";
import { blocosPara, CATEGORIAS, temSeparacao, textoCarga } from "../utils/categorias";

const TREINO_VISTO = "treino_visto";   // "M" | "F"

const STATUS_CFG = {
  fechado:   { label: "Academia fechada", cor: "var(--danger)",  bg: "color-mix(in srgb, var(--danger) 7%, transparent)",  borda: "color-mix(in srgb, var(--danger) 25%, transparent)" },
  vazio:     { label: "Bem vazio", cor: "var(--info)",  bg: "color-mix(in srgb, var(--info) 7%, transparent)",  borda: "color-mix(in srgb, var(--info) 25%, transparent)" },
  tranquilo: { label: "Tranquilo", cor: "var(--success)",  bg: "color-mix(in srgb, var(--success) 7%, transparent)",  borda: "color-mix(in srgb, var(--success) 25%, transparent)" },
  cheio:     { label: "Cheio", cor: "var(--warning)",  bg: "color-mix(in srgb, var(--warning) 7%, transparent)",  borda: "color-mix(in srgb, var(--warning) 25%, transparent)" },
  lotado:    { label: "Lotado", cor: "var(--danger)",  bg: "color-mix(in srgb, var(--danger) 7%, transparent)",  borda: "color-mix(in srgb, var(--danger) 25%, transparent)" },
};

// ── Notificações ────────────────────────────────────────────────────────────

const NOTIF_SUPPORTED =
  typeof window !== "undefined" &&
  "Notification" in window &&
  "serviceWorker" in navigator &&
  "PushManager" in window;

function useNotifEstado() {
  const [estado, setEstado] = useState(() => {
    if (!NOTIF_SUPPORTED) return "unsupported";
    if (Notification.permission === "granted") return "granted";
    if (Notification.permission === "denied")  return "denied";
    if (localStorage.getItem("notif_dismissed")) return "dismissed";
    return "pending";
  });
  return [estado, setEstado];
}

function NotifBanner() {
  const [estado, setEstado] = useNotifEstado();
  const [carregando, setCarregando] = useState(false);

  async function ativar() {
    setCarregando(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setEstado("denied"); return; }

      const reg      = await navigator.serviceWorker.ready;
      const vapidKey = await getVapidKey();
      const sub      = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
      const { endpoint, keys } = sub.toJSON();
      await subscribePush({ endpoint, keys });
      setEstado("granted");
    } catch {
      setEstado("dismissed");
    } finally {
      setCarregando(false);
    }
  }

  function dispensar() {
    localStorage.setItem("notif_dismissed", "1");
    setEstado("dismissed");
  }

  if (estado !== "pending") return null;

  return (
    <div className="notif-banner">
      <span className="notif-banner-icon"><Bell size={16} /></span>
      <span className="notif-banner-texto">Receba um aviso quando o treino sair</span>
      <button className="notif-banner-btn" onClick={ativar} disabled={carregando}>
        {carregando ? "Ativando..." : "Ativar"}
      </button>
      <button className="notif-banner-fechar" onClick={dispensar} aria-label="Fechar"><X size={18} aria-hidden="true" /></button>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────

function formatarData(dataStr) {
  const [ano, mes, dia] = dataStr.split("-");
  return capitalizar(new Date(ano, mes - 1, dia).toLocaleDateString("pt-BR", {
    weekday: "short", day: "numeric", month: "short"
  }));
}

function PresencasHoje() {
  const [presencas, setPresencas] = useState({ nomes: [], total: 0 });
  const [expandido, setExpandido] = useState(false);

  useEffect(() => {
    getPresencas().then(setPresencas).catch(() => {});
  }, []);

  const total = presencas.total;
  if (total === 0) return null;

  return (
    <div className="vou-strip">
      <button type="button" className="vou-strip-main" aria-expanded={expandido} onClick={() => setExpandido(e => !e)}>
        <span className="vou-strip-texto">
          <Users size={14} /> {total} {total === 1 ? "pessoa treinando" : "pessoas treinando"} hoje
        </span>
        <ChevronDown size={18} className={expandido ? "backup-seta aberta" : "backup-seta"} aria-hidden="true" />
      </button>
      {expandido && (
        <div className="vou-strip-nomes">
          {presencas.nomes.map(n => (
            <span key={n} className="vou-nome-pill">{n.split(" ")[0]}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Hoje({ sexo, dia, onEscolherDia, onLogoStart, onLogoEnd, onVerDesafio }) {
  const [treinoDoDia,   setTreino]        = useState(null);
  const [amanha,        setAmanha]        = useState(null);   // treino de amanhã, se já saiu
  const [estado,        setEstado]        = useState("carregando");
  const [treinoRelativo,setTreinoRelativo]= useState("hoje"); // "hoje" | "proximo" | "ultimo"
  // Dia com dois treinos: abre no ranking do aluno ou no que ele viu da última vez neste celular.
  const [escolhido, setEscolhido] = useState(() => sexo || localStorage.getItem(TREINO_VISTO) || null);
  function escolherTreino(id) {
    localStorage.setItem(TREINO_VISTO, id);
    setEscolhido(id);
  }
  const academia = useStatusAcademia();
  const statusAcad = academia?.status;

  function dataHoje() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }

  useEffect(() => {
    getTreinoHoje()
      .then(t => {
        const hoje = dataHoje();
        const rel = t.data === hoje ? "hoje" : t.data > hoje ? "proximo" : "ultimo";
        setTreino(t); setTreinoRelativo(rel); setEstado("ok");
      })
      .catch(() => {
        getTreinoUltimo()
          .then(t => {
            const hoje = dataHoje();
            const rel = t.data === hoje ? "hoje" : t.data > hoje ? "proximo" : "ultimo";
            setTreino(t); setTreinoRelativo(rel); setEstado("ok");
          })
          .catch(err => setEstado(err.status === 404 ? "vazio" : "erro"));
      });
    getTreinoAmanha()
      .then(t => setAmanha(t?.data === dataDaquiA(1) ? t : null))   // a cópia sem internet pode ser de ontem
      .catch(() => {});
  }, []);

  // Sem treino hoje, o próximo já aparece sozinho; a escolha só existe com os dois dias publicados.
  const doisDias  = treinoRelativo === "hoje" && !!treinoDoDia && !!amanha;
  const verAmanha = doisDias && dia === amanha.data;
  const treino    = verAmanha ? amanha : treinoDoDia;
  const ehDeHoje  = treinoRelativo === "hoje" && !verAmanha;
  function abrirDia(data) {        // null = hoje
    onEscolherDia(data);
    window.scrollTo(0, 0);
  }
  const separado = temSeparacao(treino?.blocos);
  const blocos = !treino || (separado && !escolhido) ? [] : blocosPara(treino.blocos, separado ? escolhido : null);
  const [reacoes, reagir] = useReacoes(blocos.filter(b => !b.sugestao).flatMap(b => b.linhas.map(l => l.id)));
  const cfg = statusAcad ? STATUS_CFG[statusAcad] : null;

  return (
    <div className="page">
      <PageHeader
        titulo="Treino"
        sub={treino && treinoRelativo === "hoje" ? (verAmanha ? "Amanhã · " : "") + formatarData(treino.data) : undefined}
        onVoltar={verAmanha ? () => abrirDia(null) : undefined} voltarLabel="Treino de hoje"
        onLogoStart={onLogoStart} onLogoEnd={onLogoEnd}
      />

      <main className="feed">
        {cfg && (
          <div className="status-banner" style={{ background: cfg.bg, borderColor: cfg.borda }}>
            <span className="status-banner-emoji"><Icone de={STATUS_ICONE[statusAcad]} /></span>
            <div className="status-banner-texto">
              <span className="status-banner-label" style={{ color: cfg.cor }}>{cfg.label}</span>
              <span className="status-banner-sub">Atualizado às {academia.hora}</span>
            </div>
          </div>
        )}

        {estado === "carregando" && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><Hourglass size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Carregando treino...</p>
          </div>
        )}

        {estado === "vazio" && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><Coffee size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Nenhum treino publicado ainda</p>
            <p className="estado-vazio-sub">Quando o instrutor publicar, o treino aparece aqui.</p>
          </div>
        )}

        {estado === "erro" && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><WifiOff size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Não deu para carregar</p>
            <p className="estado-vazio-sub">Verifique sua internet e abra o app de novo.</p>
          </div>
        )}

        {estado === "ok" && treino && (
          <>
            <NotifBanner />
            {treinoRelativo === "proximo" && (
              <div className="ultimo-treino-banner">
                <CalendarDays size={16} aria-hidden="true" />
                <span>Sem treino hoje. O próximo é <strong>{formatarData(treino.data)}</strong></span>
              </div>
            )}
            {treinoRelativo === "ultimo" && (
              <div className="ultimo-treino-banner">
                <CalendarDays size={16} aria-hidden="true" />
                <span>Sem treino hoje. Este é o último: <strong>{formatarData(treino.data)}</strong></span>
              </div>
            )}
            {ehDeHoje && <PresencasHoje />}

            {separado && (
              <div className="escolher-treino">
                {!escolhido && <p className="escolher-treino-titulo">{verAmanha ? "Amanhã são" : ehDeHoje ? "Hoje são" : "Neste dia são"} dois treinos. Qual é o seu?</p>}
                <Opcoes rotulo="Treino de" valor={escolhido} onEscolher={escolherTreino}
                  opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.plural }))} />
              </div>
            )}
            {blocos.map(bloco =>
              bloco.sugestao
                ? <SugestaoCard key={bloco.id} bloco={bloco} />
                : <BlocoCard key={bloco.id} bloco={bloco} reacoes={reacoes} onReagir={reagir} />
            )}
            {treino.desafio && (
              <button className="desafio-teaser" onClick={onVerDesafio} disabled={!ehDeHoje}>
                <span className="desafio-teaser-icon"><Trophy size="1em" aria-hidden="true" /></span>
                <span className="desafio-teaser-nome">
                  {treino.desafio.nome}
                  {textoCarga(treino.desafio, sexo) && <span className="desafio-carga">{textoCarga(treino.desafio, sexo)}</span>}
                </span>
                {ehDeHoje && (      // a tela Desafio é sempre a do dia
                  <span className="desafio-teaser-cta">
                    {treino.desafio.pontuacoes?.length > 0 ? "Ver ranking" : "Ver desafio"} <ChevronRight size={16} aria-hidden="true" />
                  </span>
                )}
              </button>
            )}
            {doisDias && !verAmanha && (
              <button type="button" className="ver-amanha" onClick={() => abrirDia(amanha.data)}>
                Ver treino de amanhã <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
