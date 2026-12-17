import { useEffect, useRef, useState } from "react";
import { postTreino, getTreinoPorData } from "../api/treino";
import { getHistorico, getTreino } from "../api/ranking";
import { getBanco } from "../api/banco";
import { capitalizar } from "../utils/texto";
import { ArrowDown, ArrowUp, Check, Clapperboard, History, Plus, Trophy, X } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { dataDaquiA, dataLocal } from "../utils/data";
import Opcoes from "../components/Opcoes";
import { confirmar } from "../utils/confirmar";
import { CATEGORIAS, categoria, temSeparacao } from "../utils/categorias";

function fmtData(data) {
  const [a, m, d] = data.split("-");
  return capitalizar(new Date(Number(a), Number(m) - 1, Number(d))
    .toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }));
}

let nextId = 1000;
const uid = () => ++nextId;
const novoBloco = (publico = null) => ({ id: uid(), nome: "", sugestao: false, publico, linhas: [] });
const copiarBloco = (b, publico) => ({ ...b, id: uid(), publico, linhas: b.linhas.map(l => ({ ...l, id: uid() })) });
const temConteudo = blocos => blocos.some(b => b.nome.trim() || b.linhas.some(l => l.exercicio.trim()));

/** Dia com dois treinos: cada bloco é de um deles (o que era comum vira uma cópia em cada). */
const separarBlocos = blocos => CATEGORIAS.flatMap(c =>
  blocos.filter(b => !b.publico || b.publico === c.id).map(b => copiarBloco(b, c.id)));
const novaLinha = () => ({ id: uid(), exercicio: "", serie: "", dropset: false, video_url: "" });

function apiParaEstado(treino) {
  const blocos = treino.blocos.map(b => ({
      id: uid(), nome: b.nome, sugestao: b.sugestao, publico: b.publico ?? null,
      linhas: b.linhas.map(l => ({ id: uid(), exercicio: l.exercicio, serie: l.serie, dropset: l.dropset, video_url: l.video_url || "" })),
    }));
  return {
    blocos: temSeparacao(blocos) ? separarBlocos(blocos) : blocos,
    desafioNome: treino.desafio?.nome || "",
    desafioMenorMelhor: !!treino.desafio?.menor_melhor,
    cargas: { M: treino.desafio?.carga_m || "", F: treino.desafio?.carga_f || "" },
  };
}

export default function Admin({ dataInicial, onLogout, onVoltar }) {
  const hoje = dataLocal();
  const [blocos, setBlocos]           = useState([novoBloco()]);
  const [desafioNome, setDesafioNome] = useState("");
  const [desafioMenorMelhor, setDesafioMenorMelhor] = useState(false);   // desafio de tempo
  const [cargas, setCargas]           = useState({ M: "", F: "" });       // carga do desafio por categoria
  const [aba, setAba]                 = useState("M");     // treino aberto quando o dia tem dois
  const [banco, setBanco]             = useState([]);
  const [salvando, setSalvando]       = useState(false);
  const [msg, setMsg]                 = useState(null);
  const [temTreino, setTemTreino]     = useState(false);
  const [dataSel, setDataSel]         = useState(dataInicial || hoje);
  const [pickerAberto,   setPickerAberto]   = useState(false);
  const [pickerItens,    setPickerItens]    = useState([]);
  const [pickerLoad,     setPickerLoad]     = useState(false);
  const pickerRef = useRef(null);
  const diaPedido = useRef(null);                                 // ignora a resposta de um dia que já não está aberto
  const [falhouAbrir, setFalhouAbrir] = useState(false);          // sem saber o que já existe, publicar apagaria
  const [resultados, setResultados]   = useState(0);              // resultados já anotados no desafio do dia

  function carregarData(data) {
    setBlocos([novoBloco()]); setDesafioNome(""); setDesafioMenorMelhor(false); setCargas({ M: "", F: "" }); setTemTreino(false); setMsg(null);
    setFalhouAbrir(false); setResultados(0);
    diaPedido.current = data;
    getTreinoPorData(data)
      .then(t => { if (diaPedido.current !== data) return; setResultados(t.desafio?.pontuacoes?.length ?? 0); const { blocos: b, desafioNome: d, desafioMenorMelhor: mm, cargas: c } = apiParaEstado(t); setCargas(c); setBlocos(b); setDesafioNome(d); setDesafioMenorMelhor(mm); setTemTreino(true); })
      .catch(err => {
        if (diaPedido.current !== data || err.status === 404) return;   // 404: dia sem treino
        setFalhouAbrir(true);
        setMsg({ tipo: "erro", texto: "Não deu para abrir o treino deste dia. Verifique a internet e tente de novo." });
      });
  }

  useEffect(() => {
    getBanco().then(b => setBanco(b.map(e => e.nome))).catch(() => {});
    carregarData(dataSel);
  // roda só ao abrir o editor: carrega o treino do dia em que ele foi aberto
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Blocos ── */
  const separado = temSeparacao(blocos);
  const visiveis = separado ? blocos.filter(b => b.publico === aba) : blocos;
  const outraAba = aba === "M" ? "F" : "M";

  async function escolherModo(dois) {
    if (dois === separado) return;
    if (dois) { setBlocos(separarBlocos(blocos)); setAba("M"); return; }
    const nome = categoria(aba).plural.toLowerCase();
    if (temConteudo(blocos.filter(b => b.publico === outraAba)) &&
        !await confirmar({ titulo: "Voltar para um treino só?", texto: `Fica o treino de ${nome}, que está aberto. O outro sai.`, acao: "Voltar" })) return;
    setBlocos(visiveis.map(b => ({ ...b, publico: null })));
  }

  // recomeça o treino aberto a partir do outro, para mudar só o que for diferente
  async function copiarDoOutro() {
    if (temConteudo(visiveis) &&
        !await confirmar({
          titulo: `Trocar o treino de ${categoria(aba).plural.toLowerCase()}?`,
          texto: `Vira uma cópia do treino de ${categoria(outraAba).plural.toLowerCase()}.`, acao: "Trocar" })) return;
    setBlocos(p => {
      const outro = p.filter(b => b.publico === outraAba);
      return [...outro, ...outro.map(b => copiarBloco(b, aba))];
    });
  }

  const addBloco    = () => setBlocos(p => [...p, novoBloco(separado ? aba : null)]);
  const removeBloco = async id => {
    const bloco = blocos.find(b => b.id === id);
    if (temConteudo([bloco]) && !await confirmar({
      titulo: `Remover o bloco ${bloco.nome.trim() || "sem nome"}?`, texto: "Os exercícios dele saem junto.", acao: "Remover" })) return;
    setBlocos(p => {
      const resto = p.filter(b => b.id !== id);
      // cada treino do dia fica com pelo menos um bloco, senão o dia deixaria de ter dois
      return separado && !resto.some(b => b.publico === aba) ? [...resto, novoBloco(aba)] : resto;
    });
  };
  const updateBloco = (id, campo, val) => setBlocos(p => p.map(b => b.id === id ? { ...b, [campo]: val } : b));
  const moverBloco  = (id, dir) => setBlocos(p => {
    const vizinho = visiveis[visiveis.findIndex(b => b.id === id) + dir];
    if (!vizinho) return p;
    const arr = [...p], idx = p.findIndex(b => b.id === id), alvo = p.findIndex(b => b.id === vizinho.id);
    [arr[idx], arr[alvo]] = [arr[alvo], arr[idx]]; return arr;
  });

  /* ── Linhas ── */
  const addLinha    = bid => setBlocos(p => p.map(b => b.id === bid ? { ...b, linhas: [...b.linhas, novaLinha()] } : b));
  const removeLinha = (bid, lid) => setBlocos(p => p.map(b => b.id === bid ? { ...b, linhas: b.linhas.filter(l => l.id !== lid) } : b));
  const updateLinha = (bid, lid, campo, val) => setBlocos(p => p.map(b =>
    b.id === bid ? { ...b, linhas: b.linhas.map(l => l.id === lid ? { ...l, [campo]: val } : l) } : b
  ));

  /* ── Picker de treinos anteriores ── */
  async function abrirPicker() {
    if (pickerAberto) { setPickerAberto(false); return; }
    setPickerAberto(true);
    if (pickerItens.length > 0) return; // já carregado
    setPickerLoad(true);
    try {
      const hist = await getHistorico();
      setPickerItens(hist.filter(t => t.data !== hoje).slice(0, 5));
    } catch { /* silencioso */ }
    finally { setPickerLoad(false); }
  }

  async function carregarTreino(id) {
    setPickerAberto(false);
    try {
      const treino = await getTreino(id);
      const { blocos: b, desafioNome: d, desafioMenorMelhor: mm, cargas: c } = apiParaEstado(treino);
      setCargas(c);
      setDesafioMenorMelhor(mm);
      setBlocos(b); setDesafioNome(d);
      setMsg({ tipo: "ok", texto: "Treino carregado. Edite e publique." });
    } catch { setMsg({ tipo: "erro", texto: "Erro ao carregar treino." }); }
  }

  /* ── Publicar ── */
  async function publicar() {
    const blocosValidos = blocos.filter(b => b.nome.trim());
    if (!blocosValidos.length) { setMsg({ tipo: "erro", texto: "Adicione pelo menos um bloco com nome." }); return; }
    const vazio = separado && CATEGORIAS.find(c => !blocosValidos.some(b => b.publico === c.id));
    if (vazio) {
      setAba(vazio.id);
      setMsg({ tipo: "erro", texto: `Falta montar o treino de ${vazio.plural.toLowerCase()}.` });
      return;
    }
    if (resultados > 0 && !desafioNome.trim() &&
        !await confirmar({
          titulo: "Publicar sem o desafio?",
          texto: `${resultados === 1 ? "O resultado já anotado será apagado" : `Os ${resultados} resultados já anotados serão apagados`}. Não dá para desfazer.`,
          acao: "Publicar" })) return;
    // homens primeiro, depois mulheres, cada um na sua ordem
    blocosValidos.sort((a, b) => (a.publico === "F") - (b.publico === "F"));
    setSalvando(true); setMsg(null);
    try {
      await postTreino({
        blocos: blocosValidos.map(b => ({
          nome: b.nome.trim(), sugestao: b.sugestao, publico: b.publico,
          linhas: b.linhas.filter(l => l.exercicio.trim()).map(l => ({
            exercicio: l.exercicio.trim(), serie: l.serie.trim(), dropset: l.dropset,
            video_url: l.video_url?.trim() || null,
          })),
        })),
        desafio_nome: desafioNome.trim(),
        desafio_menor_melhor: desafioMenorMelhor,
        desafio_carga_m: cargas.M.trim() || null,
        desafio_carga_f: cargas.F.trim() || null,
        data: dataSel,
      });
      setTemTreino(true);
      if (!desafioNome.trim()) setResultados(0);
      const ehHoje = dataSel === hoje;
      setMsg({ tipo: "ok", texto: temTreino
        ? (ehHoje ? "Treino de hoje atualizado!" : "Treino atualizado!")
        : (ehHoje ? "Treino publicado! Alunos já podem ver." : dataSel === dataDaquiA(1) ? "Treino de amanhã publicado! Alunos já podem ver." : `Treino de ${fmtData(dataSel)} agendado!`) });
      getBanco().then(b => setBanco(b.map(e => e.nome))).catch(() => {});
    } catch (err) {
      setMsg({ tipo: "erro", texto: err.message });
    } finally { setSalvando(false); }
  }

  return (
    <div className="page">
      <PageHeader
        titulo="Editar treino"
        onVoltar={onVoltar}
        voltarLabel="Painel"
        acoes={<>
          <span className="admin-badge">Admin</span>
          {!onVoltar && <button className="btn-logout" onClick={onLogout}>Sair</button>}
        </>}
      />

      <main className="feed">
        <div className="admin-toolbar">
          <input
            type="date"
            className="date-sel"
            aria-label="Dia do treino"
            value={dataSel}
            onChange={e => { setDataSel(e.target.value); carregarData(e.target.value); }}
          />
          <div className="admin-toolbar-acoes">
            <div style={{ position: "relative" }} ref={pickerRef}>
              <button
                className={`btn-icon ${pickerAberto ? "ativo" : ""}`}
                title="Usar um treino anterior" aria-label="Usar um treino anterior" aria-expanded={pickerAberto}
                onClick={abrirPicker}
              ><History size={17} aria-hidden="true" /></button>
              {pickerAberto && (
                <div className="treino-picker">
                  <p className="treino-picker-titulo">Usar um treino anterior</p>
                  {pickerLoad && <p className="treino-picker-vazio">Carregando...</p>}
                  {!pickerLoad && pickerItens.length === 0 && (
                    <p className="treino-picker-vazio">Nenhum treino anterior.</p>
                  )}
                  {pickerItens.map(t => (
                    <button key={t.id} className="treino-picker-item" onClick={() => carregarTreino(t.id)}>
                      <span className="treino-picker-data">{fmtData(t.data)}</span>
                      <span className="treino-picker-info">
                        {t.separado ? "Homens e mulheres" : `${t.total_blocos} blocos · ${t.total_exercicios} ex.`}
                        {t.desafio_nome && <> · <Trophy size={12} aria-hidden="true" /></>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {falhouAbrir
              ? <button className="btn-publicar" onClick={() => carregarData(dataSel)}>Tentar de novo</button>
              : <button className="btn-publicar" onClick={publicar} disabled={salvando}>
                  {salvando ? "Salvando..." : temTreino ? "Atualizar" : "Publicar"}
                </button>}
          </div>
        </div>

        {msg ? (
          <p role={msg.tipo === "ok" ? "status" : "alert"} className={msg.tipo === "ok" ? "msg-ok" : "login-erro"}>{msg.texto}</p>
        ) : temTreino && (
          <p className="date-sel-badge"><Check size={14} aria-hidden="true" /> {dataSel > hoje ? "Treino deste dia já agendado" : "Treino deste dia já publicado"}</p>
        )}

        {/* Datalist para autocomplete */}
        <datalist id="banco">
          {banco.map(nome => <option key={nome} value={nome} />)}
        </datalist>

        <div className="treino-modo">
          <Opcoes rotulo="Treinos do dia" valor={separado} onEscolher={escolherModo}
            opcoes={[{ id: false, label: "Um treino" }, { id: true, label: "Homens e mulheres" }]} />
          {separado && (
            <>
              <div className="treino-abas" role="tablist" aria-label="Treino aberto">
                {CATEGORIAS.map(c => (
                  <button key={c.id} type="button" role="tab" aria-selected={aba === c.id}
                    className={`treino-aba ${aba === c.id ? "ativo" : ""}`} onClick={() => setAba(c.id)}>
                    Treino de {c.plural.toLowerCase()}
                  </button>
                ))}
              </div>
              <button type="button" className="btn-copiar-treino" onClick={copiarDoOutro}>
                Copiar do treino de {categoria(outraAba).plural.toLowerCase()}
              </button>
            </>
          )}
        </div>

        {visiveis.map((bloco, idx) => (
          <div key={bloco.id} className={`bloco-card admin-bloco ${bloco.sugestao ? "sugestao-card" : ""}`}>
            <div className="admin-bloco-header">
              <input className="input-bloco-nome" placeholder="Nome do bloco…"
                value={bloco.nome} onChange={e => updateBloco(bloco.id, "nome", e.target.value)} />
              <div className="admin-bloco-actions">
                <button className="btn-icon" aria-label="Subir bloco" onClick={() => moverBloco(bloco.id, -1)} disabled={idx === 0}><ArrowUp size={16} aria-hidden="true" /></button>
                <button className="btn-icon" aria-label="Descer bloco" onClick={() => moverBloco(bloco.id, 1)} disabled={idx === visiveis.length - 1}><ArrowDown size={16} aria-hidden="true" /></button>
                <button className="btn-icon danger" aria-label="Remover bloco" onClick={() => removeBloco(bloco.id)}><X size={16} aria-hidden="true" /></button>
              </div>
            </div>

            <label className="toggle-sugestao">
              <input type="checkbox" checked={bloco.sugestao}
                onChange={e => updateBloco(bloco.id, "sugestao", e.target.checked)} />
              <span>Opcional (o aluno toca para abrir)</span>
            </label>

            <div className="admin-linhas">
              {bloco.linhas.map(linha => (
                <div key={linha.id} className="admin-linha-wrap">
                  <div className="admin-linha">
                    <input list="banco" className="input-exercicio" placeholder="Exercício"
                      value={linha.exercicio} onChange={e => updateLinha(bloco.id, linha.id, "exercicio", e.target.value)} />
                    <input className="input-serie" placeholder="Séries (ex.: 4x 10)"
                      value={linha.serie} onChange={e => updateLinha(bloco.id, linha.id, "serie", e.target.value)} />
                    <label className="ds-toggle" title="Drop Set">
                      <input type="checkbox" checked={linha.dropset}
                        onChange={e => updateLinha(bloco.id, linha.id, "dropset", e.target.checked)} />
                      <span className={`ds-label ${linha.dropset ? "ativo" : ""}`}>Drop set</span>
                    </label>
                    <button
                      className={`btn-icon video-toggle ${linha.video_url ? "tem-video" : ""}`}
                      title="Vídeo de demonstração" aria-label="Vídeo de demonstração"
                      onClick={() => updateLinha(bloco.id, linha.id, "_videoAberto", !linha._videoAberto)}
                    ><Clapperboard size={16} aria-hidden="true" /></button>
                    <button className="btn-icon danger" aria-label="Remover exercício" onClick={() => removeLinha(bloco.id, linha.id)}><X size={16} aria-hidden="true" /></button>
                  </div>
                  {linha._videoAberto && (
                    <input
                      className="input-video-url"
                      placeholder="URL do vídeo (YouTube, etc.)"
                      value={linha.video_url}
                      onChange={e => updateLinha(bloco.id, linha.id, "video_url", e.target.value)}
                      autoFocus
                    />
                  )}
                </div>
              ))}
              <button className="btn-add-linha" onClick={() => addLinha(bloco.id)}><Plus size={15} aria-hidden="true" /> Exercício</button>
            </div>
          </div>
        ))}

        <button className="btn-add-bloco" onClick={addBloco}><Plus size={16} aria-hidden="true" /> Novo bloco</button>

        <div className="bloco-card admin-desafio">
          <div className="bloco-header">
            <div className="bloco-accent" />
            <span className="bloco-nome"><Trophy size={14} aria-hidden="true" /> Desafio do dia</span>
          </div>
          <div>
            <input list="banco" className="input-desafio" placeholder="Ex.: Agachamento com salto"
              value={desafioNome} onChange={e => setDesafioNome(e.target.value)} />
            {desafioNome.trim() && (
              <label className="desafio-tempo-opcao">
                <input type="checkbox" checked={desafioMenorMelhor} onChange={e => setDesafioMenorMelhor(e.target.checked)} />
                <span><strong>Desafio de tempo</strong> — menor tempo vence (lance como 3:45). Não entra na soma de reps do ranking do mês.</span>
              </label>
            )}
            {desafioNome.trim() && (
              <div className="desafio-cargas">
                {CATEGORIAS.map(c => (
                  <label key={c.id}>Carga {c.plural.toLowerCase()}
                    <input className="input-desafio" placeholder="Opcional" maxLength={30}
                      value={cargas[c.id]} onChange={e => setCargas(v => ({ ...v, [c.id]: e.target.value }))} />
                  </label>
                ))}
              </div>
            )}
            <p className="desafio-hint">{desafioNome.trim() ? "Os resultados são anotados na aba Desafio." : "Deixe vazio se não tiver desafio."}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
