import { useEffect, useState } from "react";
import { ClipboardList, Trophy, MapPin, Eye, RefreshCw, Pencil, Plus } from "lucide-react";
import { getTreinoHoje, getSemana } from "../api/treino";
import { getDesafioHoje } from "../api/desafio";
import { getStatus, putStatus } from "../api/academia";
import { capitalizar } from "../utils/texto";
import { horaCurta } from "../utils/data";
import { blocosPara, CATEGORIAS, temSeparacao } from "../utils/categorias";
import Icone from "../components/Icone";
import { STATUS_ICONE } from "../utils/icones";
import PageHeader from "../components/PageHeader";
import { avisarErro } from "../utils/confirmar";
import { getSeguranca } from "../api/auth";
import { ShieldAlert } from "lucide-react";

const STATUS_OPCOES = [
  { val: "vazio",     label: "Vago" },
  { val: "tranquilo", label: "Tranquilo" },
  { val: "cheio",     label: "Cheio" },
  { val: "lotado",    label: "Lotado" },
  { val: "fechado",   label: "Fechado" },
];

export default function AdminDashboard({ onEditarTreino, onAnotar, onVerComoAluno, onIrAjustes }) {
  const [senhaPadrao, setSenhaPadrao] = useState(false);
  useEffect(() => { getSeguranca().then(s => setSenhaPadrao(s.senha_padrao)).catch(() => {}); }, []);
  const [treino,        setTreino]        = useState(null);
  const [desafio,       setDesafio]       = useState(null);
  const [status,        setStatus]        = useState({ ativo: false, status: "tranquilo" });
  const [salvandoStatus,setSalvandoStatus]= useState(false);
  const [carregando,    setCarregando]    = useState(true);
  const [semana,        setSemana]        = useState([]);

  function carregar() {
    setCarregando(true);
    Promise.allSettled([
      getTreinoHoje().then(t => {
        const now = new Date();
        const hojeStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
        setTreino(t.data === hojeStr ? t : null);
      }).catch(() => setTreino(null)),
      getDesafioHoje().then(setDesafio).catch(() => setDesafio(null)),
      getStatus().then(setStatus).catch(() => {}),
      getSemana((() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`; })()).then(setSemana).catch(() => {}),
    ]).finally(() => setCarregando(false));
  }

  useEffect(() => { carregar(); }, []);

  async function atualizarStatus(novoAtivo, novoVal) {
    setSalvandoStatus(true);
    try {
      const r = await putStatus({ ativo: novoAtivo, status: novoVal });
      setStatus(r);
    } catch (err) { avisarErro(err, "Não foi possível atualizar o movimento."); }
    finally { setSalvandoStatus(false); }
  }

  const hoje = capitalizar(new Date().toLocaleDateString("pt-BR", {
    weekday: "long", day: "numeric", month: "long",
  }));
  const pontuacoes      = desafio?.pontuacoes?.length ?? 0;

  return (
    <div className="page">
      <PageHeader
        titulo="Painel"
        sub={hoje}
        acoes={<span className="admin-badge">Admin</span>}
      />

      <main className="feed">
        {senhaPadrao && (
          <button className="aviso-seguranca" onClick={onIrAjustes}>
            <ShieldAlert size={18} aria-hidden="true" />
            <span>Você ainda usa a <strong>senha padrão</strong> do admin. Toque para trocar em Ajustes.</span>
          </button>
        )}

        {/* ── SEMANA ── */}
        {semana.length > 0 && (
          <div className="semana-strip">
            {(() => {
              const now = new Date();
              const hojeStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
              return semana.map(dia => {
              const [, , d] = dia.data.split("-");
              const label = new Date(dia.data + "T12:00:00")
                .toLocaleDateString("pt-BR", { weekday: "short" })
                .replace(".", "");
              return (
                <button
                  key={dia.data}
                  className={`semana-dia ${dia.data === hojeStr ? "hoje" : ""} ${dia.tem_treino ? "tem-treino" : ""}`}
                  onClick={() => onEditarTreino(dia.data)}
                  title={dia.tem_treino ? `${dia.total_blocos} bloco(s)` : "Sem treino"}
                >
                  <span className="semana-dia-label">{label}</span>
                  <span className="semana-dia-num">{d}</span>
                  <span className="semana-dia-dot" />
                </button>
              );
            });})()}
          </div>
        )}

        {/* ── TREINO ── */}
        <div className="dash-card">
          <div className="dash-card-header">
            <span className="dash-card-icon"><ClipboardList size={18} /></span>
            <span className="dash-card-titulo">Treino de hoje</span>
            <span className={`dash-badge ${treino ? "ok" : "vazio"}`} style={{ marginLeft: "auto" }}>
              {treino ? "Publicado" : "Não publicado"}
            </span>
          </div>

          {treino ? (
            <>
              {(temSeparacao(treino.blocos) ? CATEGORIAS : [{ id: null }]).map(c => {
              const blocos = blocosPara(treino.blocos, c.id);
              return (
              <div key={c.id ?? "unico"} className="dash-treino">
              {c.plural && <p className="dash-treino-de">{c.plural}</p>}
              <div className="dash-treino-stats">
                <div className="dash-mini-stat">
                  <span className="dash-mini-val">{blocos.length}</span>
                  <span className="dash-mini-label">{blocos.length === 1 ? "bloco" : "blocos"}</span>
                </div>
                <div className="dash-mini-stat">
                  <span className="dash-mini-val">{blocos.reduce((a, b) => a + b.linhas.length, 0)}</span>
                  <span className="dash-mini-label">exercícios</span>
                </div>
                {treino.desafio && (
                  <div className="dash-mini-stat">
                    <span className="dash-mini-val"><Trophy size={18} /></span>
                    <span className="dash-mini-label">desafio</span>
                  </div>
                )}
              </div>
              <div className="dash-blocos-chips">
                {blocos.map(b => (
                  <span key={b.id} className={`dash-bloco-chip ${b.sugestao ? "sugestao" : ""}`}>
                    {b.nome}
                  </span>
                ))}
              </div>
              </div>
              );
              })}
            </>
          ) : (
            <p className="dash-vazio-hint">Nenhum treino publicado hoje.</p>
          )}

          <button className="dash-action-btn" onClick={() => onEditarTreino()}>
            {treino ? <><Pencil size={15} aria-hidden="true" /> Editar treino</> : <><Plus size={15} aria-hidden="true" /> Criar treino</>}
          </button>
        </div>

        {/* ── DESAFIO + STATUS (linha) ── */}
        <div className="dash-row">
          <div className="dash-card dash-half">
            <div className="dash-card-header">
              <span className="dash-card-icon"><Trophy size={18} /></span>
              <span className="dash-card-titulo">Desafio de hoje</span>
              {desafio && (
                <span className={`dash-badge ${desafio.fechado ? "ok" : "aberto"}`}>
                  {desafio.fechado ? "Encerrado" : "Aberto"}
                </span>
              )}
            </div>
            {desafio ? (
              <div className="dash-desafio">
                <p className="dash-desafio-nome">{desafio.nome}</p>
                <p className="dash-desafio-sub">
                  {pontuacoes === 0 ? "Nenhum resultado anotado" : `${pontuacoes} ${pontuacoes === 1 ? "resultado anotado" : "resultados anotados"}`}
                </p>
              </div>
            ) : (
              <p className="dash-vazio-hint">Sem desafio hoje.</p>
            )}
            {desafio && !desafio.fechado && (
              <button className="dash-action-btn" onClick={onAnotar}>
                <Pencil size={15} aria-hidden="true" /> Anotar resultados
              </button>
            )}
          </div>

          <div className="dash-card dash-half">
            <div className="dash-card-header">
              <span className="dash-card-icon"><MapPin size={18} /></span>
              <span className="dash-card-titulo">Movimento da academia</span>
              <label className="status-toggle-wrap" style={{ marginLeft: "auto" }}>
                <input type="checkbox" className="status-toggle-input" aria-label="Mostrar o movimento aos alunos"
                  checked={status.ativo} disabled={salvandoStatus}
                  onChange={e => atualizarStatus(e.target.checked, status.status)} />
                <span className={`status-toggle-track ${status.ativo ? "on" : ""}`}>
                  <span className="status-toggle-thumb" />
                </span>
              </label>
            </div>
            {status.ativo ? (
              <>
              <div className="status-opcoes-grid">
                {STATUS_OPCOES.map(op => (
                  <button key={op.val}
                    className={`status-opcao-btn ${status.status === op.val ? "ativo" : ""}`}
                    disabled={salvandoStatus}
                    onClick={() => atualizarStatus(true, op.val)}>
                    <span className="status-opcao-emoji"><Icone de={STATUS_ICONE[op.val]} /></span>
                    <span className="status-opcao-label">{op.label}</span>
                  </button>
                ))}
              </div>
              {status.atualizado_em && (
                <p className="status-prazo">
                  Atualizado às {horaCurta(status.atualizado_em)}. {status.status === "fechado"
                    ? "Fica no ar até o fim do dia."
                    : `Sai do ar às ${horaCurta(status.expira_em)}; toque de novo para renovar.`}
                </p>
              )}
              </>
            ) : (
              <p className="dash-vazio-hint">
                {status.expirado
                  ? "Saiu do ar por falta de atualização. Ative para informar de novo."
                  : "Ative para exibir aos alunos."}
              </p>
            )}
          </div>
        </div>

        {/* ── VER COMO ALUNO ── */}
        <button className="dash-preview-btn" onClick={onVerComoAluno}>
          <Eye size={15} />  Ver como aluno
        </button>

        {/* ── ATUALIZAR ── */}
        <button className="dash-refresh-btn" onClick={carregar} disabled={carregando}>
          {carregando ? "Atualizando..." : <><RefreshCw size={14} />  Atualizar dados</>}
        </button>

      </main>
    </div>
  );
}
