import { useEffect, useState } from "react";
import { getChamada, marcarPresenca, desmarcarPresenca } from "../api/presenca";
import { Pencil } from "lucide-react";
import EditarAluno from "../components/EditarAluno";
import PageHeader from "../components/PageHeader";

const PER_PAGE = 20;

export default function AdminAlunos({ onVoltar }) {
  const [chamada,    setChamada]    = useState([]);
  const [busca,      setBusca]      = useState("");
  const [page,       setPage]       = useState(1);
  const [carregando, setCarregando] = useState(true);
  const [toggling,   setToggling]   = useState(new Set());

  const [editandoId, setEditandoId] = useState(null);   // aluno_id em edição

  useEffect(() => {
    setCarregando(true);
    getChamada()
      .then(setChamada)
      .catch(() => {})
      .finally(() => setCarregando(false));
  }, []);

  async function togglePresenca(nome, presente, aluno_id) {
    setToggling(prev => new Set(prev).add(nome));
    try {
      presente ? await desmarcarPresenca(aluno_id) : await marcarPresenca(aluno_id);
      setChamada(prev => prev.map(a =>
        a.aluno_id === aluno_id ? { ...a, presente: !presente } : a
      ));
    } catch { /* silencioso */ }
    finally {
      setToggling(prev => { const s = new Set(prev); s.delete(nome); return s; });
    }
  }

  // Filtra pela busca
  const buscaNorm = busca.trim().toLowerCase();
  const filtrados = chamada.filter(a =>
    !buscaNorm || a.nome.toLowerCase().includes(buscaNorm) || (a.apelido || "").toLowerCase().includes(buscaNorm)
  );

  // Ordena: presentes por chegada, ausentes alfabético
  const ordenados = [...filtrados].sort((a, b) => {
    if (a.presente && b.presente) return a.ordem_chegada - b.ordem_chegada;
    if (a.presente !== b.presente) return a.presente ? -1 : 1;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  // Paginação
  const totalPages = Math.max(1, Math.ceil(ordenados.length / PER_PAGE));
  const pagina     = Math.min(page, totalPages);
  const visiveis   = ordenados.slice((pagina - 1) * PER_PAGE, pagina * PER_PAGE);

  useEffect(() => { setPage(1); }, [busca]);

  const totalPresentes = chamada.filter(a => a.presente).length;

  return (
    <div className="page">
      <PageHeader
        titulo="Chamada"
        onVoltar={onVoltar}
        voltarLabel="Painel"
        acoes={<span className="admin-badge">Admin</span>}
        extra={<span className="dash-badge ok">{totalPresentes}/{chamada.length}</span>}
      />

      <main className="feed">
        {carregando ? (
          <div className="estado-vazio">
            <span className="estado-vazio-icon">⏳</span>
            <p className="estado-vazio-titulo">Carregando...</p>
          </div>
        ) : (
          <>
            <input
              className="chamada-busca"
              placeholder="Buscar aluno ou apelido..."
              value={busca}
              onChange={e => setBusca(e.target.value)}
              autoComplete="off"
              autoFocus
            />

            {visiveis.length === 0 ? (
              <p className="dash-vazio-hint">
                {buscaNorm ? `Nenhum resultado para "${busca}".` : "Nenhum aluno cadastrado."}
              </p>
            ) : (
              <div className="chamada-lista">
                {visiveis.map(aluno => {
                  const { aluno_id, nome, apelido, presente, ordem_chegada } = aluno;
                  const editando = editandoId === aluno_id;
                  return (
                    <div key={aluno_id} className={editando ? "chamada-bloco aberto" : "chamada-bloco"}>
                      <div
                        className={`chamada-item ${presente ? "presente" : ""}`}
                        onClick={() => { if (!toggling.has(nome)) togglePresenca(nome, presente, aluno_id); }}
                      >
                        <span className="chamada-check">
                          {toggling.has(nome) ? "…" : presente ? "✓" : ""}
                        </span>
                        <div className="chamada-info">
                          <span className="chamada-nome">{nome}</span>
                          {apelido && <span className="apelido-sub">{apelido}</span>}
                        </div>
                        <div className="chamada-right" onClick={e => e.stopPropagation()}>
                          {presente && <span className="chamada-ordem">{ordem_chegada}º</span>}
                          <button type="button" className="chamada-edit-apelido" aria-label={`Editar ${nome}`}
                            aria-expanded={editando} onClick={() => setEditandoId(editando ? null : aluno_id)}>
                            <Pencil size={15} />
                          </button>
                        </div>
                      </div>
                      {editando && (
                        <EditarAluno aluno={aluno} onFechar={() => setEditandoId(null)}
                          onSalvo={campos => setChamada(prev => prev.map(a => a.aluno_id === aluno_id ? { ...a, ...campos } : a))} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="alunos-paginacao">
                <button className="pag-btn" disabled={pagina === 1}
                  onClick={() => setPage(p => p - 1)}>← Anterior</button>
                <span className="pag-info">{pagina} / {totalPages}</span>
                <button className="pag-btn" disabled={pagina === totalPages}
                  onClick={() => setPage(p => p + 1)}>Próxima →</button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
