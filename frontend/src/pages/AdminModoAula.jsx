import { useEffect, useRef, useState } from "react";
import { getChamada, marcarPresenca, desmarcarPresenca } from "../api/presenca";
import { getDesafioHoje, postPontuacao, deletePontuacao, fecharDesafio } from "../api/desafio";
import { Check, ChevronDown, Flag, Plus, Trophy, Trash2, UserMinus, Users, X } from "lucide-react";
import { putSexoAluno } from "../api/aluno";
import PageHeader from "../components/PageHeader";
import Opcoes from "../components/Opcoes";
import { CATEGORIAS, textoCarga } from "../utils/categorias";

export default function AdminModoAula({ onVoltar, onVerAlunos }) {
  const [chamada,   setChamada]   = useState([]);
  const [desafio,   setDesafio]   = useState(null);
  const [busca,     setBusca]     = useState("");
  const [marcando,  setMarcando]  = useState(null);
  const [editando,  setEditando]  = useState(null); // aluno_id com o campo de resultado aberto
  const [aberto,    setAberto]    = useState(null); // aluno_id com as ações à mostra
  const [valorEdit, setValorEdit] = useState("");
  const [salvando,  setSalvando]  = useState(null);
  const [confirmandoFechar, setConfirmandoFechar] = useState(false);
  const inputRef = useRef(null);

  async function carregar() {
    const [c, d] = await Promise.allSettled([
      getChamada(),
      getDesafioHoje(),
    ]);
    if (c.status === "fulfilled") setChamada(c.value);
    if (d.status === "fulfilled") setDesafio(d.value);
    else setDesafio(null);
  }

  useEffect(() => { carregar(); }, []);

  // ── Presença ──────────────────────────────────────────────────
  const presentes = chamada
    .filter(a => a.presente)
    .sort((a, b) => a.ordem_chegada - b.ordem_chegada);

  const buscaNorm = busca.trim().toLowerCase();
  const sugestoes = buscaNorm
    ? chamada.filter(a => !a.presente && a.nome.toLowerCase().includes(buscaNorm)).slice(0, 5)
    : [];

  async function marcarAluno({ aluno_id }) {
    setBusca("");
    setMarcando(aluno_id);
    try {
      await marcarPresenca(aluno_id);
      const nova = await getChamada();
      setChamada(nova);
    } catch (err) { window.alert(err.message); }
    finally { setMarcando(null); inputRef.current?.focus(); }
  }

  async function desmarcarAluno({ aluno_id }) {
    setMarcando(aluno_id);
    try {
      await desmarcarPresenca(aluno_id);
      const nova = await getChamada();
      setChamada(nova);
      setAberto(null);
    } catch (err) { window.alert(err.message); }
    finally { setMarcando(null); }
  }

  // ── Score ─────────────────────────────────────────────────────
  const scoreMap = {};
  (desafio?.pontuacoes ?? []).forEach(p => {
    if (p.aluno_id) scoreMap[p.aluno_id] = p;
  });

  function abrirEdicao(aluno_id, valorAtual = "") {
    setAberto(null);
    setEditando(aluno_id);
    setValorEdit(valorAtual);
  }

  async function salvarScore({ nome, aluno_id }) {
    if (!valorEdit.trim() || !desafio) return;
    setSalvando(aluno_id);
    try {
      await postPontuacao(desafio.id, nome, valorEdit.trim(), aluno_id);
      const d = await getDesafioHoje();
      setDesafio(d);
      setEditando(null);
      setValorEdit("");
    } catch (err) { window.alert(err.message); }
    finally { setSalvando(null); }
  }

  // Aluno que ainda não escolheu: o instrutor resolve ali mesmo, para ele entrar no ranking certo
  async function definirSexo(aluno_id, sexo) {
    try {
      await putSexoAluno(aluno_id, sexo);
      setChamada(c => c.map(a => a.aluno_id === aluno_id ? { ...a, sexo } : a));
    } catch (err) { window.alert(err.message); }
  }

  async function removerScore(id) {
    try {
      await deletePontuacao(id);
      const d = await getDesafioHoje();
      setDesafio(d);
      setAberto(null);
    } catch (err) { window.alert(err.message); }
  }

  async function fechar() {
    try {
      await fecharDesafio(desafio.id);
      await carregar();
      setConfirmandoFechar(false);
    } catch (err) { window.alert(err.message); }
  }

  const totalComScore = Object.keys(scoreMap).length;

  return (
    <div className="page">
      <PageHeader
        titulo="Modo Aula"
        onVoltar={onVoltar}
        voltarLabel="Painel"
        acoes={<span className="admin-badge">Admin</span>}
        extra={<>
          <span className="dash-badge ok">{presentes.length}/{chamada.length}</span>
          {onVerAlunos && (
            <button className="btn-logout" onClick={onVerAlunos} title="Ver todos os alunos" aria-label="Ver todos os alunos"><Users size={16} aria-hidden="true" /></button>
          )}
        </>}
      />

      <main className="feed">

        {/* ── Busca de chegadas ── */}
        <div className="modoaula-busca-wrap">
          <input
            ref={inputRef}
            className="chamada-busca modoaula-busca"
            placeholder="Aluno chegou? Buscar..."
            value={busca}
            onChange={e => setBusca(e.target.value)}
            autoComplete="off"
          />
          {sugestoes.length > 0 && (
            <div className="dash-chamada-sugestoes">
              {sugestoes.map(a => (
                <button
                  key={a.aluno_id}
                  className="dash-chamada-sug"
                  disabled={marcando === a.aluno_id}
                  onClick={() => marcarAluno(a)}
                >
                  <Plus size={15} aria-hidden="true" /> {a.nome}
                </button>
              ))}
            </div>
          )}
          {buscaNorm && sugestoes.length === 0 && (
            <p className="dash-chamada-sem-result">Nenhum ausente com esse nome.</p>
          )}
        </div>

        {/* ── Label do desafio ── */}
        {desafio && (
          <div className="modoaula-desafio-label">
            <span>
              <Trophy size={14} aria-hidden="true" /> {desafio.nome}
              {textoCarga(desafio) && <span className="desafio-carga">{textoCarga(desafio)}</span>}
            </span>
            {desafio.fechado
              ? <span className="dash-badge ok">Encerrado</span>
              : totalComScore > 0 && <span className="dash-badge aberto">{totalComScore} {totalComScore === 1 ? "anotado" : "anotados"}</span>
            }
          </div>
        )}

        {/* ── Lista de presentes ── */}
        {presentes.length === 0 ? (
          <p className="dash-vazio-hint" style={{ textAlign: "center", paddingTop: 24 }}>
            Ninguém chegou ainda. Busque o nome acima para marcar presença.
          </p>
        ) : (
          <div className="modoaula-lista">
            {presentes.map(a => {
              const score = scoreMap[a.aluno_id];
              const editando_ = editando === a.aluno_id;
              const aberto_   = aberto === a.aluno_id;

              return (
                <div key={a.aluno_id} className={`modoaula-row ${score ? "tem-score" : ""} ${editando_ ? "editando" : ""}`}>
                  <button type="button" className="modoaula-aluno" aria-expanded={aberto_}
                    onClick={() => { setEditando(null); setAberto(aberto_ ? null : a.aluno_id); }}>
                    <span className="modoaula-ordem">{a.ordem_chegada}º</span>
                    <span className="modoaula-nome">{a.nome}</span>
                    {!editando_ && <ChevronDown size={16} className={aberto_ ? "backup-seta aberta" : "backup-seta"} aria-hidden="true" />}
                  </button>

                  {/* Sem desafio ou desafio encerrado */}
                  {(!desafio || desafio.fechado) && score && (
                    <span className="modoaula-score-final">{score.valor}</span>
                  )}

                  {/* Desafio aberto — campo inline */}
                  {desafio && !desafio.fechado && (
                    editando_ ? (
                      <div className="modoaula-edit-wrap">
                        <input
                          className="modoaula-score-input"
                          value={valorEdit}
                          onChange={e => setValorEdit(e.target.value)}
                          placeholder={desafio.menor_melhor ? "3:45" : "reps"}
                          inputMode={desafio.menor_melhor ? "text" : "numeric"}
                          autoFocus
                          onKeyDown={e => {
                            if (e.key === "Enter")  salvarScore(a);
                            if (e.key === "Escape") { setEditando(null); setValorEdit(""); }
                          }}
                        />
                        <button
                          className="modoaula-ok"
                          aria-label="Salvar resultado"
                          disabled={salvando === a.aluno_id || !valorEdit.trim()}
                          onClick={() => salvarScore(a)}
                        >
                          {salvando === a.aluno_id ? "…" : <Check size={18} aria-hidden="true" />}
                        </button>
                        <button className="modoaula-cancel" aria-label="Cancelar" onClick={() => { setEditando(null); setValorEdit(""); }}>
                          <X size={18} aria-hidden="true" />
                        </button>
                      </div>
                    ) : score ? (
                      <button
                        className="modoaula-score-val"
                        onClick={() => abrirEdicao(a.aluno_id, score.valor)}
                        title="Toque para corrigir"
                      >
                        {score.valor}
                      </button>
                    ) : (
                      <button className="modoaula-add-score" onClick={() => abrirEdicao(a.aluno_id)}>
                        Anotar
                      </button>
                    )
                  )}

                  {aberto_ && (
                    <div className="modoaula-acoes">
                      {score && !desafio.fechado && (
                        <button type="button" className="btn-contorno" onClick={() => removerScore(score.id)}>
                          <Trash2 size={15} aria-hidden="true" /> Apagar resultado
                        </button>
                      )}
                      <button type="button" className="btn-contorno" disabled={marcando === a.aluno_id} onClick={() => desmarcarAluno(a)}>
                        <UserMinus size={15} aria-hidden="true" /> Tirar presença
                      </button>
                    </div>
                  )}

                  {desafio && !desafio.fechado && !a.sexo && (
                    <div className="modoaula-categoria">
                      <span>Ranking:</span>
                      <Opcoes pequeno rotulo={`Ranking de ${a.nome}`} valor={null}
                        onEscolher={sexo => definirSexo(a.aluno_id, sexo)}
                        opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Encerrar desafio ── */}
        {desafio && !desafio.fechado && totalComScore > 0 && (
          <div style={{ marginTop: 8 }}>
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

      </main>
    </div>
  );
}
