import { useEffect, useState } from "react";
import { getTreinoHoje, getTreinoUltimo } from "../api/treino";
import { getRankingMensal } from "../api/ranking";
import { getAvisos } from "../api/aviso";
import useStatusAcademia from "../utils/useStatusAcademia";
import { Dumbbell, Megaphone, Trophy, Calendar, Flame, ChevronRight } from "lucide-react";
import { capitalizar } from "../utils/texto";
import Icone from "../components/Icone";
import Medalha from "../components/Medalha";
import Avatar from "../components/Avatar";
import useFotosRanking from "../hooks/useFotosRanking";
import { STATUS_ICONE, AVISO_ICONE } from "../utils/icones";
import PageHeader from "../components/PageHeader";
import { blocosPara, gruposDoRanking, itensDe, temSeparacao } from "../utils/categorias";

const STATUS_CFG = {
  fechado:   { label: "fechada", cor: "var(--danger)" },
  vazio:     { label: "bem vazia", cor: "var(--info)" },
  tranquilo: { label: "tranquila", cor: "var(--success)" },
  cheio:     { label: "cheia", cor: "var(--warning)" },
  lotado:    { label: "lotada", cor: "var(--danger)" },
};

const CAT_CFG = {
  aviso:   { cor: "var(--info)" },
  evento:  { cor: "var(--accent)" },
  feriado: { cor: "var(--warning)" },
};

function fmt(dataStr) {
  const [a, m, d] = dataStr.split("-");
  return capitalizar(new Date(Number(a), Number(m) - 1, Number(d))
    .toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }));
}

export default function Inicio({ frequencia, nome, apelido, foto, sexo, onVerTreino, onVerAvisos, onVerPerfil, onLogoStart, onLogoEnd }) {
  const [treino,        setTreino]       = useState(null);
  const [treinoEstado,  setTreinoEstado] = useState("carregando");
  const [treinoRelativo,setTreinoRelativo]= useState("hoje"); // "hoje" | "proximo" | "ultimo"
  const [ranking,       setRanking]      = useState([]);
  const [avisos,        setAvisos]       = useState([]);
  const fotos = useFotosRanking();
  const academia = useStatusAcademia();
  const acadStatus = academia?.status;

  const streak      = frequencia?.treinos_seguidos;
  const presencasMes = frequencia?.mes;

  function dataHoje() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }

  useEffect(() => {
    getTreinoHoje()
      .then(t => {
        const hoje = dataHoje();
        // Servidor pode estar em UTC e retornar treino de amanhã como "hoje"
        const rel = t.data === hoje ? "hoje" : t.data > hoje ? "proximo" : "ultimo";
        setTreino(t); setTreinoRelativo(rel); setTreinoEstado("ok");
      })
      .catch(() => {
        getTreinoUltimo()
          .then(t => {
            const hoje = dataHoje();
            const rel = t.data === hoje ? "hoje" : t.data > hoje ? "proximo" : "ultimo";
            setTreino(t); setTreinoRelativo(rel); setTreinoEstado("ok");
          })
          .catch(err => setTreinoEstado(err.status === 404 ? "vazio" : "erro"));
      });

    getRankingMensal()
      .then(r => setRanking(Array.isArray(r) ? r : []))
      .catch(() => {});

    getAvisos()
      .then(a => setAvisos(Array.isArray(a) ? a : []))
      .catch(() => {});
  }, []);

  // um pódio por categoria (a do aluno primeiro); sem categorias, um só
  const grupos = gruposDoRanking(ranking).filter(g => g.id !== "sem");
  const podios = (grupos.length ? [...grupos].sort((a, b) => (b.id === sexo) - (a.id === sexo)) : [{ id: null }])
    .map(g => ({ ...g, itens: itensDe(ranking, g.id).slice(0, 3) }))
    .filter(g => g.itens.length > 0);
  const blocos = blocosPara(treino?.blocos ?? [], sexo);
  const avisosPreview  = avisos.slice(0, 2);
  const totalExercicios = blocos.reduce((a, b) => a + b.linhas.length, 0);

  return (
    <div className="page">
      <PageHeader titulo="Início" onLogoStart={onLogoStart} onLogoEnd={onLogoEnd} />

      <main className="feed">

        {/* ── PERFIL ── */}
        <button type="button" className="inicio-perfil-card" onClick={onVerPerfil}>
          <Avatar foto={foto} nome={nome} tamanho={52} />
          <div className="inicio-perfil-info">
            <p className="inicio-perfil-nome">{nome || "Aluno"}</p>
            {apelido && <span className="apelido-sub">{apelido}</span>}
            <div className="inicio-perfil-stats">
              {streak > 0 && (
                <span className="inicio-stat-pill streak"><Flame size={12} /> {streak} {streak === 1 ? "treino seguido" : "treinos seguidos"}</span>
              )}
              {presencasMes != null && (
                <span className="inicio-stat-pill"><Calendar size={12} /> {presencasMes} {presencasMes === 1 ? "treino" : "treinos"} no mês</span>
              )}
            </div>
          </div>
          <span className="inicio-perfil-chevron"><ChevronRight size={18} aria-hidden="true" /></span>
        </button>

        {/* ── STATUS DA ACADEMIA ── */}
        {acadStatus && STATUS_CFG[acadStatus] && (
          <div className="inicio-status-pill" style={{ color: STATUS_CFG[acadStatus].cor, borderColor: `color-mix(in srgb, ${STATUS_CFG[acadStatus].cor} 27%, transparent)` }}>
            <Icone de={STATUS_ICONE[acadStatus]} />
            <span>Academia {STATUS_CFG[acadStatus].label}</span>
            <span className="inicio-status-hora">às {academia.hora}</span>
          </div>
        )}

        {/* ── TREINO DE HOJE ── */}
        <button type="button"
          className={`inicio-card ${treinoEstado === "ok" ? "clicavel" : ""}`}
          disabled={treinoEstado !== "ok"}
          onClick={onVerTreino}
        >
          <div className="inicio-card-header">
            <span className="inicio-card-icon"><Dumbbell size={18} /></span>
            <span className="inicio-card-titulo">
              {{ hoje: "Treino de hoje", proximo: "Próximo treino", ultimo: "Último treino" }[treinoRelativo]}
            </span>
            {treinoEstado === "ok" && treinoRelativo === "hoje"    && <span className="dash-badge ok"      style={{ marginLeft: "auto" }}>Publicado</span>}
            {treinoEstado === "ok" && treinoRelativo === "proximo" && <span className="dash-badge proximo" style={{ marginLeft: "auto" }}>Em breve</span>}
            {treinoEstado === "ok" && treinoRelativo === "ultimo"  && <span className="dash-badge vazio"   style={{ marginLeft: "auto" }}>Sem treino hoje</span>}
            {treinoEstado === "vazio"                              && <span className="dash-badge vazio"   style={{ marginLeft: "auto" }}>Sem treino</span>}
          </div>

          {treinoEstado === "ok" && treino && (
            <>
              <p className="inicio-card-sub">
                {fmt(treino.data)} · {!sexo && temSeparacao(treino.blocos)
                  ? "Homens e mulheres"
                  : `${blocos.length} bloco${blocos.length !== 1 ? "s" : ""} · ${totalExercicios} exercício${totalExercicios !== 1 ? "s" : ""}`}
                {treino.desafio && " · com desafio"}
              </p>
              <p className="inicio-card-cta">
                Ver treino <ChevronRight size={16} aria-hidden="true" />
              </p>
            </>
          )}

          {treinoEstado === "vazio" && (
            <p className="inicio-card-sub">Nenhum treino publicado ainda.</p>
          )}

          {treinoEstado === "erro" && (
            <p className="inicio-card-sub">Não deu para carregar. Verifique sua internet.</p>
          )}

          {treinoEstado === "carregando" && (
            <p className="inicio-card-sub">Carregando...</p>
          )}
        </button>

        {/* ── CAMPEÃO DO MÊS ── */}
        {podios.length > 0 && (
          <div className="inicio-card">
            <div className="inicio-card-header">
              <span className="inicio-card-icon"><Trophy size={18} /></span>
              <span className="inicio-card-titulo">{podios.length > 1 ? "Campeões do mês" : "Campeão do mês"}</span>
            </div>
            {podios.map(g => (
              <div key={g.id ?? "geral"}>
                {g.ranking && <p className="inicio-podio-titulo">{g.ranking}</p>}
                {g.itens.map((a, i) => (
                  <div key={a.aluno_id ?? a.nome} className="inicio-campeao">
                    <span className="inicio-campeao-medal"><Medalha pos={i} /></span>
                    <Avatar foto={fotos[a.aluno_id]} nome={a.nome} tamanho={34} />
                    <span className="inicio-campeao-nome">{a.nome.split(" ")[0]}</span>
                    <span className="inicio-campeao-reps">{a.total.toFixed(0)} reps</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* ── AVISOS ── */}
        {avisosPreview.length > 0 && (
          <div className="inicio-card">
            <div className="inicio-card-header">
              <span className="inicio-card-icon"><Megaphone size={18} /></span>
              <span className="inicio-card-titulo">Avisos</span>
              <button className="inicio-ver-mais" onClick={onVerAvisos}>
                Ver todos <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            {avisosPreview.map(a => {
              const cfg = CAT_CFG[a.categoria] || CAT_CFG.aviso;
              return (
                <button type="button" key={a.id} className="inicio-aviso-item" onClick={onVerAvisos}>
                  <span className="inicio-aviso-emoji" style={{ color: cfg.cor }}><Icone de={AVISO_ICONE[a.categoria] || AVISO_ICONE.aviso} /></span>
                  <span className="inicio-aviso-titulo">{a.titulo}</span>
                </button>
              );
            })}
          </div>
        )}

      </main>
    </div>
  );
}
