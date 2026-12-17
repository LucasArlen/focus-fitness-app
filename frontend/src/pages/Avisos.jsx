import { useEffect, useRef, useState } from "react";
import { comprimirImagem } from "../utils/imagem";
import { getAvisos, criarAviso, deletarAviso, confirmarAviso } from "../api/aviso";
import { Megaphone, CalendarDays, PartyPopper, Camera, Check, ChevronDown, Hourglass, Inbox, Plus, Trash2, Users, WifiOff, X } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { dataLocal, dataDaquiA } from "../utils/data";
import { avisarErro, confirmar } from "../utils/confirmar";

const CAT_ICON = { aviso: Megaphone, evento: CalendarDays, feriado: PartyPopper };

const CAT_CFG = {
  aviso:   { label: "Aviso",   cor: "var(--info)" },
  evento:  { label: "Evento",  cor: "var(--accent)" },
  feriado: { label: "Feriado", cor: "var(--warning)" },
};

function formatarExpira(dataStr) {
  const [ano, mes, dia] = String(dataStr).split("-");
  const d = new Date(Number(ano), Number(mes) - 1, Number(dia));
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
}

function resumoConfs(confs) {
  const nomes = confs.map(c => c.aluno_nome.split(" ")[0]);
  if (nomes.length === 0) return "";
  if (nomes.length === 1) return `${nomes[0]} vai comparecer`;
  if (nomes.length === 2) return `${nomes[0]} e ${nomes[1]} vão comparecer`;
  return `${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
}

function AvisoCard({ aviso, isAdmin, alunoId, onDeletar, onConfirmar }) {
  const cfg = CAT_CFG[aviso.categoria] || CAT_CFG.aviso;
  const jaConfirmou = aviso.confirmacoes?.some(c => alunoId && c.aluno_id === alunoId);
  const total = aviso.confirmacoes?.length ?? 0;
  const [expandirConfs, setExpandirConfs] = useState(false);

  return (
    <div className={`aviso-card aviso-cat-${aviso.categoria}`}>
      <div className="aviso-card-top">
        <span className="aviso-cat-badge" style={{ color: cfg.cor }}>
          {(() => { const Icon = CAT_ICON[aviso.categoria] || Megaphone; return <Icon size={13} />; })()} {cfg.label}
        </span>
        <span className="aviso-expira">até {formatarExpira(aviso.expira_em)}</span>
        {isAdmin && (
          <button className="aviso-del-btn" onClick={() => onDeletar(aviso)} aria-label={`Excluir ${aviso.titulo}`}><Trash2 size={16} aria-hidden="true" /></button>
        )}
      </div>

      <h3 className="aviso-titulo">{aviso.titulo}</h3>

      {aviso.data_evento && (
        <p className="aviso-data-evento"><CalendarDays size={13} /> {aviso.data_evento}</p>
      )}

      {/* Status de confirmação — logo abaixo da data */}
      {aviso.categoria === "evento" && !isAdmin && jaConfirmou && (
        <div className="aviso-conf-confirmado">
          <span className="aviso-conf-label"><Check size={14} aria-hidden="true" /> Confirmado</span>
          <button className="aviso-conf-cancelar" onClick={() => onConfirmar(aviso.id)} aria-label="Cancelar presença"><X size={16} aria-hidden="true" /></button>
        </div>
      )}

      {aviso.corpo && (
        <p className="aviso-corpo">{aviso.corpo}</p>
      )}

      {aviso.foto && (
        <img className="aviso-foto" src={aviso.foto} alt="" loading="lazy" />
      )}

      {/* Rodapé do evento */}
      {aviso.categoria === "evento" && (
        <div className="aviso-confs">
          {total > 0 && (
            <button className="aviso-confs-toggle" aria-expanded={expandirConfs} onClick={() => setExpandirConfs(v => !v)}>
              <span className="aviso-confs-resumo"><Users size={13} /> {resumoConfs(aviso.confirmacoes)}</span>
              <ChevronDown size={16} className={expandirConfs ? "backup-seta aberta" : "backup-seta"} aria-hidden="true" />
            </button>
          )}
          {expandirConfs && (
            <div className="aviso-confs-lista">
              {aviso.confirmacoes.map(c => (
                <span key={c.aluno_id ?? c.aluno_nome} className="aviso-conf-pill">{c.aluno_nome.split(" ")[0]}</span>
              ))}
            </div>
          )}
          {!isAdmin && !jaConfirmou && (
            <button className="aviso-conf-btn" onClick={() => onConfirmar(aviso.id)}>
              Confirmar presença
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Formulário de criação (admin) ────────────────────────────────────────────



function AdminForm({ onCriado }) {
  const [aberto, setAberto] = useState(false);
  const [titulo,     setTitulo]     = useState("");
  const [corpo,      setCorpo]      = useState("");
  const [categoria,  setCategoria]  = useState("aviso");
  const [dataEvento, setDataEvento] = useState("");
  // validade padrão: 7 dias (antes vinha vazia e o botão Publicar ficava travado sem explicação)
  const [expiraEm,   setExpiraEm]   = useState(() => dataDaquiA(7));
  const [foto,       setFoto]       = useState(null);
  const [salvando,   setSalvando]   = useState(false);
  const [erro,       setErro]       = useState("");
  const fileRef = useRef();

  function resetar() {
    setTitulo(""); setCorpo(""); setCategoria("aviso");
    setDataEvento(""); setExpiraEm(dataDaquiA(7)); setFoto(null); setErro("");
  }

  async function handleFoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Comprime para máx 900px, qualidade 65% — reduz de ~2MB para ~50-80KB
    try {
      setFoto(await comprimirImagem(file, 900, 0.65));
      setErro("");
    } catch { setErro("Não foi possível abrir essa foto. Tente outra."); }
  }

  async function salvar(e) {
    e.preventDefault();
    if (!titulo.trim() || !expiraEm) { setErro("Título e validade são obrigatórios."); return; }
    setSalvando(true); setErro("");
    try {
      const novo = await criarAviso({
        titulo: titulo.trim(),
        corpo: corpo.trim() || null,
        foto: foto || null,
        categoria,
        data_evento: dataEvento.trim() || null,
        expira_em: expiraEm,
      });
      onCriado(novo);
      resetar();
      setAberto(false);
    } catch (e) {
      setErro(e.message || "Erro ao criar aviso.");
    } finally {
      setSalvando(false);
    }
  }

  if (!aberto) {
    return (
      <button className="aviso-novo-btn" onClick={() => setAberto(true)}>
        <Plus size={17} aria-hidden="true" /> Novo aviso
      </button>
    );
  }

  return (
    <form className="aviso-form" onSubmit={salvar}>
      <h2 className="aviso-form-titulo">Novo aviso</h2>

      <div className="aviso-form-cats" role="group" aria-label="Tipo">
        {Object.entries(CAT_CFG).map(([val, { label }]) => {
          const Icon = CAT_ICON[val] || Megaphone;
          return (
            <button
              key={val}
              type="button"
              aria-pressed={categoria === val}
              className={`aviso-cat-btn ${categoria === val ? "ativo" : ""}`}
              onClick={() => setCategoria(val)}
            >
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          );
        })}
      </div>

      <label className="campo">
        <span className="campo-rotulo">Título</span>
        <input className="cred-input" value={titulo} maxLength={120} autoComplete="off"
          placeholder={{ aviso: "Ex.: Nova máquina de remo", evento: "Ex.: Aulão de sábado", feriado: "Ex.: Fechado no feriado" }[categoria]}
          onChange={e => setTitulo(e.target.value)} />
      </label>

      {categoria === "evento" && (
        <label className="campo">
          <span className="campo-rotulo">Quando</span>
          <input className="cred-input" value={dataEvento} maxLength={80} autoComplete="off"
            placeholder="Ex.: Sábado, 17/05, às 10h" onChange={e => setDataEvento(e.target.value)} />
        </label>
      )}

      <label className="campo">
        <span className="campo-rotulo">Descrição <span className="campo-opcional">opcional</span></span>
        <textarea className="cred-input" rows={3} value={corpo} onChange={e => setCorpo(e.target.value)} />
      </label>

      <div className="campo">
        <span className="campo-rotulo">Foto <span className="campo-opcional">opcional</span></span>
        {foto && <img className="aviso-foto-preview" src={foto} alt="Foto escolhida" />}
        <div className="form-acoes">
          <button type="button" className="btn-contorno" onClick={() => fileRef.current?.click()}>
            <Camera size={15} aria-hidden="true" /> {foto ? "Trocar" : "Escolher foto"}
          </button>
          {foto && (
            <button type="button" className="btn-contorno" onClick={() => { setFoto(null); if (fileRef.current) fileRef.current.value = ""; }}>
              Remover
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFoto} />
      </div>

      <label className="campo">
        <span className="campo-rotulo">Mostrar até</span>
        <input className="cred-input" type="date" min={dataLocal()} value={expiraEm} onChange={e => setExpiraEm(e.target.value)} />
        <span className="campo-dica">Depois desse dia, o aviso sai do app sozinho.</span>
      </label>

      {erro && <p role="alert" className="aviso-erro">{erro}</p>}

      <div className="form-acoes">
        <button type="button" className="btn-contorno" disabled={salvando} onClick={() => { resetar(); setAberto(false); }}>Cancelar</button>
        <button type="submit" className="btn-publicar" disabled={salvando || !titulo.trim() || !expiraEm}>
          {salvando ? "Publicando..." : "Publicar"}
        </button>
      </div>
    </form>
  );
}

// ── Página principal ─────────────────────────────────────────────────────────

export default function Avisos({ isAdmin, alunoId, nomeAluno, onLogoStart, onLogoEnd }) {
  const [avisos,     setAvisos]     = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [falhou,     setFalhou]     = useState(false);

  useEffect(() => {
    getAvisos()
      .then(setAvisos)
      .catch(() => setFalhou(true))
      .finally(() => setCarregando(false));
  }, []);

  async function handleDeletar({ id, titulo }) {
    if (!await confirmar({ titulo: `Excluir "${titulo}"?`, texto: "O aviso sai do app de todos.", acao: "Excluir" })) return;
    try {
      await deletarAviso(id);
      setAvisos(prev => prev.filter(a => a.id !== id));
    } catch (err) { avisarErro(err, "Não foi possível excluir."); }
  }

  async function handleConfirmar(id) {
    try {
      const { confirmado } = await confirmarAviso(id);
      setAvisos(prev => prev.map(a => {
        if (a.id !== id) return a;
        const confs = confirmado
          ? [...(a.confirmacoes || []), { aluno_id: alunoId, aluno_nome: nomeAluno }]
          : (a.confirmacoes || []).filter(c => c.aluno_id !== alunoId);
        return { ...a, confirmacoes: confs };
      }));
    } catch (err) { avisarErro(err, "Não foi possível confirmar. Tente de novo."); }
  }

  function handleCriado(novo) {
    setAvisos(prev => [novo, ...prev]);
  }

  return (
    <div className="page">
      <PageHeader titulo="Avisos" acoes={isAdmin ? <span className="admin-badge">Admin</span> : null} onLogoStart={onLogoStart} onLogoEnd={onLogoEnd} />

      <main className="feed">
        {isAdmin && <AdminForm onCriado={handleCriado} />}

        {carregando && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><Hourglass size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Carregando...</p>
          </div>
        )}

        {falhou && avisos.length === 0 && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><WifiOff size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Não deu para carregar</p>
            <p className="estado-vazio-sub">Verifique sua internet e abra esta tela de novo.</p>
          </div>
        )}

        {!carregando && !falhou && avisos.length === 0 && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><Inbox size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Nenhum aviso por enquanto</p>
            <p className="estado-vazio-sub">{isAdmin ? "Crie um aviso, evento ou feriado para os alunos." : "Fique de olho aqui para novidades, eventos e feriados."}</p>
          </div>
        )}

        {avisos.map(a => (
          <AvisoCard
            key={a.id}
            aviso={a}
            isAdmin={isAdmin}
            alunoId={alunoId}
            onDeletar={handleDeletar}
            onConfirmar={handleConfirmar}
          />
        ))}
      </main>
    </div>
  );
}
