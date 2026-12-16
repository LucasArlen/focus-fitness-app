import { useEffect, useRef, useState } from "react";
import { deletePontuacao, fecharDesafio, getDesafioHoje, postPontuacao } from "../api/desafio";
import { getRankingMensal, getEvolucaoAluno } from "../api/ranking";
import { getChamada } from "../api/presenca";
import { Trophy, Share2, Medal, User, CircleCheck, Flag, CalendarDays, ChartColumn, ChevronLeft, ChevronRight, X, WifiOff, Hourglass } from "lucide-react";
import Medalha from "../components/Medalha";
import Avatar from "../components/Avatar";
import useFotosRanking from "../hooks/useFotosRanking";
import PageHeader from "../components/PageHeader";
import { mesLocal } from "../utils/data";
import { ordenarPontuacoes } from "../utils/desafio";
import Opcoes from "../components/Opcoes";
import { CATEGORIAS, gruposDoRanking, itensDe, textoCarga } from "../utils/categorias";


// Retorna Set dos primeiros nomes que aparecem mais de uma vez na lista
function dupsSet(nomes) {
  const count = {};
  for (const n of nomes) { const p = n.trim().split(" ")[0]; count[p] = (count[p] || 0) + 1; }
  return new Set(Object.keys(count).filter(p => count[p] > 1));
}
// "Lucas" se único, "Lucas Arlen" se há outro Lucas na lista
function exibir(nome, dups) {
  const partes = nome.trim().split(" ");
  return dups.has(partes[0]) && partes.length > 1
    ? `${partes[0]} ${partes[partes.length - 1]}`
    : partes[0];
}

function calcMeses() {
  const hoje = new Date();
  const mesAtual   = mesLocal(hoje);
  const dtPassado  = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  const mesPassado = mesLocal(dtPassado);
  const nomeAtual  = hoje.toLocaleString("pt-BR", { month: "long" });
  const nomePassado = dtPassado.toLocaleString("pt-BR", { month: "long" });
  return { mesAtual, mesPassado, nomeAtual, nomePassado };
}

function fmt(data) {
  const [a, m, d] = data.split("-");
  return `${d}/${m}`;
}

export default function AdminDesafio({ isAdmin, sexo, alunoId, nomeAluno, freqMes, onLogoStart, onLogoEnd }) {
  const [{ mesAtual, mesPassado, nomeAtual, nomePassado }] = useState(calcMeses);
  const [aba, setAba]               = useState("hoje");
  const [desafio, setDesafio]       = useState(null);
  const [estadoHoje, setEstadoHoje] = useState("carregando");
  const [anualTodos, setAnual]      = useState([]);
  const [estadoAnual, setEstadoAnual] = useState("carregando");
  const [passadoTodos, setRankingPassado] = useState([]);
  const [grupoEscolhido, setGrupo]  = useState(null);   // "M" | "F" | "sem"; começa na categoria do aluno
  const [novoSexo, setNovoSexo]     = useState(null);   // visitante ou aluno que ainda não escolheu
  const [novoNome, setNovoNome]     = useState("");
  const [novoValor, setNovoValor]   = useState("");
  const [salvando, setSalvando]     = useState(false);
  const [alunoSelecionado, setAlunoSelecionado] = useState(null);
  const [evolucao, setEvolucao]     = useState(null);   // null = carregando
  const [chamada, setChamada]       = useState([]);
  const [confirmandoFechar, setConfirmandoFechar] = useState(false);
  const fotos    = useFotosRanking();
  const nomeRef  = useRef(null);
  const valorRef = useRef(null);

  function carregarHoje() {
    getDesafioHoje()
      .then(d => { setDesafio(d); setEstadoHoje("ok"); })
      .catch(err => setEstadoHoje(err.status === 404 ? "vazio" : "erro"));
  }

  function carregarAnual() {
    getRankingMensal(mesAtual)
      .then(r => { setAnual(r); setEstadoAnual("ok"); })
      .catch(() => setEstadoAnual("erro"));
    getRankingMensal(mesPassado)
      .then(setRankingPassado)
      .catch(() => {});
  }

  useEffect(() => {
    carregarHoje();
    carregarAnual();
    if (isAdmin) getChamada().then(setChamada).catch(() => {});
  }, [isAdmin]);

  async function verEvolucao({ nome, aluno_id }) {
    setAlunoSelecionado({ nome, aluno_id });
    setEvolucao(null);
    try {
      const data = await getEvolucaoAluno(nome, aluno_id);
      setEvolucao(data);
    } catch { setEvolucao([]); }
  }

  // Um ranking por categoria. Sem ninguém categorizado, fica um só (grupo = null).
  const pontuacoes = desafio?.pontuacoes ?? [];
  const grupos = gruposDoRanking(pontuacoes, anualTodos, passadoTodos);
  const grupo  = grupos.length ? (grupos.find(g => g.id === (grupoEscolhido ?? sexo)) ?? grupos[0]).id : null;
  const rankingDe = id => ordenarPontuacoes(itensDe(pontuacoes, id), desafio?.menor_melhor);
  const ranking        = rankingDe(grupo);
  const anual          = itensDe(anualTodos, grupo);
  const rankingPassado = itensDe(passadoTodos, grupo);
  const nomeGrupo      = grupos.find(g => g.id === grupo)?.ranking;
  const seletorGrupo = grupos.length > 0 && (
    <Opcoes rotulo="Ranking" valor={grupo} onEscolher={setGrupo}
      opcoes={grupos.map(g => ({ id: g.id, label: g.ranking }))} />
  );
  const alunoDigitado  = chamada.find(a => a.nome === novoNome.trim());
  const perguntarSexo  = novoNome.trim().length > 1 && !alunoDigitado?.sexo;

  // Alunos presentes divididos entre: já pontuados / ainda não pontuados
  const idsPontuados = new Set(
    (desafio?.pontuacoes ?? []).map(p => p.aluno_id)
  );
  const presentesSemScore = chamada
    .filter(a => a.presente && !idsPontuados.has(a.aluno_id))
    .sort((a, b) => a.ordem_chegada - b.ordem_chegada);

  function selecionarAluno(nome) {
    setNovoNome(nome);
    setNovoSexo(null);
    setTimeout(() => valorRef.current?.focus(), 50);
  }

  async function adicionar(e) {
    e.preventDefault();
    if (!novoNome.trim() || !novoValor.trim()) return;
    setSalvando(true);
    try {
      const p = await postPontuacao(desafio.id, novoNome.trim(), novoValor.trim(), alunoDigitado?.aluno_id,
        perguntarSexo ? novoSexo : undefined);
      setNovoNome(""); setNovoValor(""); setNovoSexo(null);
      if (p.sexo) setGrupo(p.sexo);       // mostra o ranking onde o resultado entrou
      if (perguntarSexo && novoSexo) getChamada().then(setChamada).catch(() => {});
      carregarHoje(); carregarAnual();
      nomeRef.current?.focus();
    } catch (err) { alert(err.message); }
    finally { setSalvando(false); }
  }

  async function remover(p) {
    if (!window.confirm(`Apagar o resultado de ${p.aluno_nome} (${p.valor})?`)) return;
    await deletePontuacao(p.id).catch(err => alert(err.message));
    carregarHoje(); carregarAnual();
  }

  async function fechar() {
    await fecharDesafio(desafio.id).catch(err => alert(err.message));
    setConfirmandoFechar(false);
    carregarHoje();
  }

  async function compartilharRanking() {
    // um pódio por categoria na mesma imagem (5 de cada); sem categorias, os 10 primeiros
    const comGente = (grupos.length ? grupos : [{ id: null }])
      .map(g => ({ titulo: g.ranking, itens: rankingDe(g.id) }))
      .filter(g => g.itens.length > 0);
    if (!comGente.length) return;
    const secoes = comGente.map(g => ({ ...g, itens: g.itens.slice(0, comGente.length > 1 ? 5 : 10) }));
    const dupTodos = dupsSet(pontuacoes.map(p => p.aluno_nome));

    const W      = 600;
    const LINHA  = 58;
    const TITULO = 40;
    const H      = 160 + 48 + secoes.reduce((h, s) => h + s.itens.length * LINHA + (s.titulo ? TITULO : 0), 0);

    const canvas = document.createElement("canvas");
    canvas.width  = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // fundo
    ctx.fillStyle = "#141414";
    ctx.fillRect(0, 0, W, H);

    // barra lateral accent
    ctx.fillStyle = "#e8ff47";
    ctx.fillRect(0, 0, 5, H);

    // logo
    ctx.fillStyle = "#e8ff47";
    ctx.font = "bold 20px system-ui,sans-serif";
    ctx.fillText("Focus Fitness", 24, 42);

    // nome do desafio
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 17px system-ui,sans-serif";
    ctx.fillText(`🏆 ${desafio.nome}`, 24, 74);

    // data
    const dateStr = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    ctx.fillStyle = "#888888";
    ctx.font = "13px system-ui,sans-serif";
    const carga = textoCarga(desafio);
    ctx.fillText(carga ? `${dateStr} · ${carga}` : dateStr, 24, 98, W - 48);

    // linha divisória
    ctx.fillStyle = "#2a2a2a";
    ctx.fillRect(24, 112, W - 48, 1);

    const MEDALS_TXT = ["🥇", "🥈", "🥉"];

    let topo = 138;
    secoes.forEach(({ titulo, itens }) => {
    if (titulo) {
      ctx.fillStyle = "#e8ff47";
      ctx.font = "bold 14px system-ui,sans-serif";
      ctx.fillText(titulo.toUpperCase(), 24, topo + 12);
      topo += TITULO;
    }
    itens.forEach((p, i) => {
      const y    = topo + i * LINHA;
      const top3 = i < 3;

      // fundo destaque top 3
      if (top3) {
        ctx.fillStyle = ["rgba(255,215,0,0.07)","rgba(192,192,192,0.05)","rgba(205,127,50,0.05)"][i];
        ctx.fillRect(8, y - 4, W - 16, LINHA - 6);
      }

      // medalha / posição
      ctx.font = top3 ? "bold 22px system-ui" : "15px system-ui";
      ctx.fillStyle = top3 ? "#ffffff" : "#666666";
      ctx.fillText(top3 ? MEDALS_TXT[i] : `${i + 1}º`, 24, y + 26);

      // nome
      ctx.font = `${top3 ? "bold " : ""}15px system-ui,sans-serif`;
      ctx.fillStyle = "#ffffff";
      const nome = exibir(p.aluno_nome, dupTodos);
      ctx.fillText(nome, top3 ? 70 : 66, y + 26);

      // apelido
      const apelido = apelidoMap[p.aluno_id];
      if (apelido) {
        ctx.font = "12px system-ui,sans-serif";
        ctx.fillStyle = "#888888";
        const nomeW = ctx.measureText(nome).width;
        ctx.fillText(`· ${apelido}`, (top3 ? 70 : 66) + nomeW + 6, y + 26);
      }

      // valor
      ctx.font = "bold 16px system-ui,sans-serif";
      ctx.fillStyle = "#e8ff47";
      const valStr = `${p.valor}`;
      ctx.fillText(valStr, W - 24 - ctx.measureText(valStr).width, y + 26);

      // separador
      if (i < itens.length - 1) {
        ctx.fillStyle = "#1e1e1e";
        ctx.fillRect(60, y + LINHA - 8, W - 80, 1);
      }
    });
    topo += itens.length * LINHA;
    });

    // rodapé
    ctx.fillStyle = "#444444";
    ctx.font = "11px system-ui,sans-serif";
    ctx.fillText("Focus Fitness App", 24, H - 16);

    canvas.toBlob(async blob => {
      if (!blob) return;
      const file = new File([blob], "ranking.png", { type: "image/png" });
      try {
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: `Ranking — ${desafio.nome}`, files: [file] });
        } else {
          // fallback: baixar
          const url = URL.createObjectURL(blob);
          const a   = document.createElement("a");
          a.href = url; a.download = "ranking.png"; a.click();
          URL.revokeObjectURL(url);
        }
      } catch { /* usuário cancelou */ }
    }, "image/png");
  }

  // Sets de primeiros nomes duplicados por lista
  const dupHoje    = dupsSet(ranking.map(p => p.aluno_nome));
  const dupAnual   = dupsSet(anual.map(a => a.nome));
  const dupPassado = dupsSet(rankingPassado.map(a => a.nome));

  // Dados pessoais do aluno no ranking anual
  const meuDado   = anualTodos.find(a => alunoId && a.aluno_id === alunoId) ?? null;
  // posição na própria categoria, mesmo olhando o ranking da outra
  const meuIdx    = meuDado ? itensDe(anualTodos, grupos.length ? (meuDado.sexo || "sem") : null).indexOf(meuDado) : -1;
  // Apelido map a partir da chamada (aba Hoje)
  const apelidoMap = Object.fromEntries(chamada.filter(a => a.apelido).map(a => [a.aluno_id, a.apelido]));

  return (
    <div className="page">
      <PageHeader titulo="Desafio" acoes={isAdmin ? <span className="admin-badge">Admin</span> : null} onLogoStart={onLogoStart} onLogoEnd={onLogoEnd} />

      {/* Abas */}
      <div className="tabs-bar">
        <button className={`tab-btn ${aba === "hoje" ? "ativo" : ""}`}
          onClick={() => { setAba("hoje"); setAlunoSelecionado(null); }}>
          Hoje
        </button>
        <button className={`tab-btn ${aba === "anual" ? "ativo" : ""}`}
          onClick={() => { setAba("anual"); setAlunoSelecionado(null); }}>
          Ranking
        </button>
      </div>

      <main className="feed">

        {/* ── ABA HOJE ── */}
        {aba === "hoje" && (
          <>
            {estadoHoje === "carregando" && (
              <div className="estado-vazio">
                <span className="estado-vazio-icon"><Hourglass size="1em" aria-hidden="true" /></span>
                <p className="estado-vazio-titulo">Carregando...</p>
              </div>
            )}

            {estadoHoje === "erro" && (
              <div className="estado-vazio">
                <span className="estado-vazio-icon"><WifiOff size="1em" aria-hidden="true" /></span>
                <p className="estado-vazio-titulo">Não deu para carregar</p>
                <p className="estado-vazio-sub">Verifique sua internet e tente de novo.</p>
                <button className="btn-contorno" onClick={carregarHoje}>Tentar de novo</button>
              </div>
            )}

            {estadoHoje === "vazio" && (
              <div className="estado-vazio">
                <span className="estado-vazio-icon"><Trophy size="1em" aria-hidden="true" /></span>
                <p className="estado-vazio-titulo">Nenhum desafio hoje</p>
                <p className="estado-vazio-sub">{isAdmin ? "Para criar um, edite o treino no Painel." : "Quando tiver desafio no treino, ele aparece aqui."}</p>
              </div>
            )}

            {estadoHoje === "ok" && desafio && (
              <div className="bloco-card desafio-card">
                <div className="bloco-header">
                  <div className="bloco-accent" />
                  <span className="bloco-nome"><Trophy size={15} style={{ display:"inline", verticalAlign:"middle", marginRight:4 }} />{desafio.nome}</span>
                  <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
                    {desafio.fechado && (
                      <span className="status-badge publicado">Finalizado</span>
                    )}
                    {pontuacoes.length > 0 && (
                      <button className="btn-compartilhar-rank" onClick={compartilharRanking}>
                        <Share2 size={13} /> Compartilhar
                      </button>
                    )}
                  </div>
                </div>

                {textoCarga(desafio, sexo) && <p className="desafio-carga desafio-carga-card">{textoCarga(desafio, sexo)}</p>}

                {/* ── ADMIN: marcar pontuações ── */}
                {isAdmin && !desafio.fechado && (
                  <div className="desafio-admin-wrap">

                    {/* Chips de alunos presentes sem score */}
                    {presentesSemScore.length > 0 && (
                      <div className="desafio-presentes">
                        <p className="desafio-presentes-label">
                          Falta anotar ({presentesSemScore.length})
                        </p>
                        <div className="desafio-presentes-chips">
                          {presentesSemScore.map(a => (
                            <button
                              key={a.aluno_id ?? a.nome}
                              className={`desafio-chip ${novoNome === a.nome ? "ativo" : ""}`}
                              onClick={() => selecionarAluno(a.nome)}
                            >
                              {a.nome.split(" ")[0]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {presentesSemScore.length === 0 && chamada.filter(a => a.presente).length > 0 && (
                      <p className="desafio-todos-ok"><CircleCheck size={15} aria-hidden="true" /> Todos os presentes já têm resultado</p>
                    )}

                    {/* Formulário */}
                    <form className="pontuacao-form" onSubmit={adicionar}>
                      <datalist id="alunos-desafio">
                        {chamada.map(a => <option key={a.aluno_id} value={a.nome} />)}
                      </datalist>
                      <input
                        ref={nomeRef}
                        className="input-exercicio"
                        list="alunos-desafio" autoComplete="off"
                        placeholder="Nome do aluno" aria-label="Nome do aluno"
                        value={novoNome}
                        onChange={e => setNovoNome(e.target.value)}
                      />
                      <input
                        ref={valorRef}
                        className="input-pontuacao"
                        placeholder={desafio.menor_melhor ? "Tempo (3:45)" : "Repetições"} aria-label="Resultado"
                        value={novoValor}
                        onChange={e => setNovoValor(e.target.value)}
                        inputMode={desafio.menor_melhor ? "text" : "numeric"}
                      />
                      <button className="btn-publicar" type="submit" disabled={salvando || !novoNome.trim() || !novoValor.trim()}>
                        {salvando ? "Salvando..." : "Anotar"}
                      </button>
                    </form>
                    {perguntarSexo && (
                      <div className="pontuacao-sexo">
                        <span>Ranking de {novoNome.trim().split(" ")[0]}:</span>
                        <Opcoes pequeno rotulo="Ranking do aluno" valor={novoSexo} onEscolher={setNovoSexo}
                          opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
                      </div>
                    )}
                  </div>
                )}

                {/* Ranking */}
                {seletorGrupo && <div className="ranking-seletor">{seletorGrupo}</div>}
                {ranking.length > 0 ? (
                  <>
                    <div className="podio">
                      {ranking.slice(0, 3).map((p, i) => (
                        <div key={p.id}
                          className={`podio-item pos-${i + 1} ${alunoId && p.aluno_id === alunoId ? "meu-podio" : ""}`}>
                          <span className="podio-foto">
                            <Avatar foto={fotos[p.aluno_id]} nome={p.aluno_nome} tamanho={56} />
                            <Medalha pos={i} />
                          </span>
                          <span className="podio-nome">{exibir(p.aluno_nome, dupHoje)}</span>
                          {apelidoMap[p.aluno_id] && <span className="apelido-sub" style={{ fontSize: 10, textAlign: "center" }}>{apelidoMap[p.aluno_id]}</span>}
                          <span className="podio-valor">{p.valor}</span>
                          {isAdmin && !desafio.fechado && (
                            <button className="btn-icon danger podio-del" aria-label={`Apagar resultado de ${p.aluno_nome}`}
                              onClick={() => remover(p)}><X size={14} aria-hidden="true" /></button>
                          )}
                        </div>
                      ))}
                    </div>

                    {ranking.length > 3 && (
                      <ol className="ranking-list ranking-rest" style={{ paddingTop: 0, paddingBottom: 12, maxHeight: 340 }}>
                        {ranking.slice(3).map((p, i) => (
                          <li key={p.id}
                            className={`ranking-item ${alunoId && p.aluno_id === alunoId ? "minha-linha" : ""}`}>
                            <span className="medalha" style={{ fontSize: 13, color: "var(--text-3)" }}>{i + 4}º</span>
                            <Avatar foto={fotos[p.aluno_id]} nome={p.aluno_nome} tamanho={34} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <span className="ranking-nome">{exibir(p.aluno_nome, dupHoje)}</span>
                              {apelidoMap[p.aluno_id] && <span className="apelido-sub">{apelidoMap[p.aluno_id]}</span>}
                            </div>
                            <span className="ranking-valor">{p.valor}</span>
                            {isAdmin && !desafio.fechado && (
                              <button className="btn-icon danger" style={{ marginLeft: "auto" }} aria-label={`Apagar resultado de ${p.aluno_nome}`}
                                onClick={() => remover(p)}><X size={15} aria-hidden="true" /></button>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                ) : (
                  <p className="estado-hint" style={{ padding: "16px 14px" }}>
                    {nomeGrupo && pontuacoes.length > 0 ? (grupo === "sem" ? "Todos os resultados de hoje já têm ranking." : `Ninguém no ${nomeGrupo.toLowerCase()} ainda.`) : "Nenhum resultado ainda."}
                  </p>
                )}

                {/* Encerrar desafio */}
                {isAdmin && !desafio.fechado && pontuacoes.length > 0 && (
                  <div className="desafio-encerrar">
                    {!confirmandoFechar ? (
                      <button className="btn-fechar-desafio" onClick={() => setConfirmandoFechar(true)}>
                        <Flag size={15} aria-hidden="true" /> Encerrar e publicar ranking
                      </button>
                    ) : (
                      <div className="desafio-confirm-fechar">
                        <span>Encerrar definitivamente? Não dá pra adicionar mais pontuações.</span>
                        <div className="desafio-confirm-acoes">
                          <button className="btn-publicar" onClick={fechar}>Confirmar</button>
                          <button className="btn-cancelar-sm" onClick={() => setConfirmandoFechar(false)}>Cancelar</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ── ABA ANUAL ── */}
        {aba === "anual" && !alunoSelecionado && (
          <>
            {/* Card "Meu Desempenho" — só para alunos */}
            {!isAdmin && nomeAluno && estadoAnual === "ok" && (
              <div className="meu-desempenho-card">
                <div className="meu-desempenho-header">
                  <span className="meu-desempenho-nome"><User size={14} aria-hidden="true" /> {nomeAluno}</span>
                  {freqMes != null && (
                    <span className="meu-desempenho-freq">
                      <CalendarDays size={12} aria-hidden="true" /> {freqMes} {freqMes === 1 ? "treino" : "treinos"} neste mês
                    </span>
                  )}
                </div>

                {meuDado ? (
                  <div className="meu-stat-grid">
                    <div className="meu-stat">
                      <span className="meu-stat-valor">
                        {meuIdx >= 0 && meuIdx < 3 ? <Medalha pos={meuIdx} /> : `${meuIdx + 1}º`}
                      </span>
                      <span className="meu-stat-label">Posição</span>
                    </div>
                    <div className="meu-stat">
                      <span className="meu-stat-valor">{meuDado.participacoes}</span>
                      <span className="meu-stat-label">Desafios</span>
                    </div>
                    <div className="meu-stat">
                      <span className="meu-stat-valor">{meuDado.melhor.toFixed(0)}</span>
                      <span className="meu-stat-label">Melhor (reps)</span>
                    </div>
                    <div className="meu-stat">
                      <span className="meu-stat-valor">{meuDado.total.toFixed(0)}</span>
                      <span className="meu-stat-label">Total (reps)</span>
                    </div>
                  </div>
                ) : (
                  <p className="meu-desempenho-vazio">
                    Participe dos desafios para aparecer no ranking
                  </p>
                )}
              </div>
            )}

            {seletorGrupo}

            {/* ── Card mês passado ── */}
            {rankingPassado.length > 0 && (
              <div className="bloco-card desafio-card ranking-passado-card">
                <div className="bloco-header">
                  <div className="bloco-accent" />
                  <span className="bloco-nome"><Medal size={14} aria-hidden="true" /> Melhores de {nomePassado}</span>
                </div>
                <ol className="ranking-list ranking-rest" style={{ paddingTop: 8, paddingBottom: 12 }}>
                  {rankingPassado.slice(0, 3).map((a, i) => (
                    <li key={a.aluno_id ?? a.nome} className={`ranking-item pos-${i + 1} ${alunoId && a.aluno_id === alunoId ? "minha-linha" : ""}`}>
                      <span className="medalha"><Medalha pos={i} /></span>
                      <Avatar foto={fotos[a.aluno_id]} nome={a.nome} tamanho={40} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span className="ranking-nome">{exibir(a.nome, dupPassado)}</span>
                        {a.apelido && <span className="apelido-sub">{a.apelido}</span>}
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <p className="ranking-valor">{a.total.toFixed(0)} reps</p>
                        <p style={{ fontSize: 11, color: "var(--text-2)" }}>{a.participacoes} desafio{a.participacoes !== 1 ? "s" : ""}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {estadoAnual === "carregando" && (
              <div className="estado-vazio"><span className="estado-vazio-icon"><Hourglass size="1em" aria-hidden="true" /></span><p className="estado-vazio-titulo">Carregando...</p></div>
            )}

            {estadoAnual === "erro" && (
              <div className="estado-vazio">
                <span className="estado-vazio-icon"><WifiOff size="1em" aria-hidden="true" /></span>
                <p className="estado-vazio-titulo">Não deu para carregar</p>
                <p className="estado-vazio-sub">Verifique sua internet e tente de novo.</p>
                <button className="btn-contorno" onClick={carregarAnual}>Tentar de novo</button>
              </div>
            )}

            {estadoAnual === "ok" && anual.length === 0 && (
              <div className="estado-vazio">
                <span className="estado-vazio-icon"><ChartColumn size="1em" aria-hidden="true" /></span>
                <p className="estado-vazio-titulo">Ninguém no ranking de {nomeAtual} ainda</p>
                <p className="estado-vazio-sub">O ranking soma os resultados dos desafios do mês.</p>
              </div>
            )}

            {estadoAnual === "ok" && anual.length > 0 && (
              <div className="bloco-card desafio-card">
                <div className="bloco-header">
                  <div className="bloco-accent" />
                  <span className="bloco-nome"><Trophy size={14} aria-hidden="true" /> Ranking de {nomeAtual}</span>
                </div>
                <ol className="ranking-list ranking-rest" style={{ paddingTop: 12, paddingBottom: 12, maxHeight: 400 }}>
                  {anual.map((a, i) => (
                    <li key={a.aluno_id ?? a.nome}>
                    <button type="button" aria-label={`${i + 1}º lugar: ${a.nome}, ${a.total.toFixed(0)} reps. Ver resultados`}
                      className={`ranking-item ranking-botao pos-${i + 1} ${alunoId && a.aluno_id === alunoId ? "minha-linha" : ""}`}
                      onClick={() => verEvolucao(a)}>
                      <span className="medalha" style={i < 3 ? undefined : { fontSize: 13, color: "var(--text-3)" }}>{i < 3 ? <Medalha pos={i} /> : `${i + 1}º`}</span>
                      <Avatar foto={fotos[a.aluno_id]} nome={a.nome} tamanho={40} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p className="ranking-nome">{exibir(a.nome, dupAnual)}</p>
                        {a.apelido && <span className="apelido-sub">{a.apelido}</span>}
                        <p style={{ fontSize: 11, color: "var(--text-2)" }}>
                          {a.participacoes} desafio{a.participacoes !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <p className="ranking-valor">{a.total.toFixed(0)} reps</p>
                        <p style={{ fontSize: 11, color: "var(--text-2)" }}>melhor: {a.melhor.toFixed(0)}</p>
                      </div>
                      <ChevronRight size={16} color="var(--text-3)" style={{ flexShrink: 0 }} aria-hidden="true" />
                    </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        )}

        {/* ── EVOLUÇÃO DO ALUNO ── */}
        {aba === "anual" && alunoSelecionado && (
          <div className="bloco-card">
            <div className="bloco-header">
              <button className="btn-icon" aria-label="Voltar ao ranking" onClick={() => setAlunoSelecionado(null)}><ChevronLeft size={18} aria-hidden="true" /></button>
              <Avatar foto={fotos[alunoSelecionado.aluno_id]} nome={alunoSelecionado.nome} tamanho={34} />
              <span className="bloco-nome">{alunoSelecionado.nome}</span>
            </div>
            {!evolucao?.length
              ? <p className="estado-hint" style={{ padding: 16 }}>{evolucao ? "Nenhum resultado encontrado." : "Carregando..."}</p>
              : <ul className="linha-list">
                  {evolucao.map((e, i) => (
                    <li key={i} className="linha-item" style={{ cursor: "default" }}>
                      <div className="linha-row">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p className="exercicio">{e.desafio}</p>
                          <p style={{ fontSize: 12, color: "var(--text-2)" }}>{fmt(e.data)}</p>
                        </div>
                        <span className="serie">{e.valor}</span>
                      </div>
                    </li>
                  ))}
                </ul>
            }
          </div>
        )}

      </main>
    </div>
  );
}
