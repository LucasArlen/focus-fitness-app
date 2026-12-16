import { useEffect, useState } from "react";
import { ChevronDown, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import PageHeader from "../components/PageHeader";
import ConviteCard from "../components/ConviteCard";
import EditarAluno from "../components/EditarAluno";
import Avatar from "../components/Avatar";
import { categoria } from "../utils/categorias";

/**
 * Aba "Alunos" do admin: convite de novos alunos + lista completa
 * (busca; tocar no aluno abre a edição).
 * A presença do dia continua no Modo Aula.
 */
export default function AdminAlunosAba() {
  const [busca,      setBusca]      = useState("");
  const [page,       setPage]       = useState(1);
  const [dados,      setDados]      = useState({ alunos: [], total: 0, pages: 1 });
  const [carregando, setCarregando] = useState(true);
  const [aberto,     setAberto]     = useState(null);   // aluno_id em edição
  const [recarga,    setRecarga]    = useState(0);      // muda para buscar a lista de novo

  // busca no servidor, com pequena espera enquanto digita
  useEffect(() => {
    const t = setTimeout(() => {
      setCarregando(true);
      apiFetch(`/alunos?page=${page}&q=${encodeURIComponent(busca.trim())}`)
        .then(setDados)
        .catch(() => setDados({ alunos: [], total: 0, pages: 1 }))
        .finally(() => setCarregando(false));
    }, busca ? 250 : 0);
    return () => clearTimeout(t);
  }, [busca, page, recarga]);

  function removido() {
    setAberto(null);
    if (dados.alunos.length === 1 && page > 1) setPage(page - 1);   // era o único da página
    else setRecarga(n => n + 1);
  }

  const atualizar = (aluno_id, campos) =>
    setDados(d => ({ ...d, alunos: d.alunos.map(a => a.aluno_id === aluno_id ? { ...a, ...campos } : a) }));

  return (
    <div className="page">
      <PageHeader titulo="Alunos" acoes={<span className="admin-badge">Admin</span>} />

      <main className="feed">
        <ConviteCard />

        <div className="dash-card">
          <div className="dash-card-header">
            <span className="dash-card-icon"><Users size={18} /></span>
            <span className="dash-card-titulo">Todos os alunos</span>
            <span className="dash-badge ok">{dados.total}</span>
          </div>

          <div className="alunos-aba-corpo">
            <input
              className="chamada-busca"
              placeholder="Buscar por nome ou apelido..."
              value={busca}
              onChange={e => { setBusca(e.target.value); setPage(1); }}
              autoComplete="off"
            />

            {!carregando && dados.alunos.length === 0 && (
              <p className="dash-vazio-hint">
                {busca.trim() ? `Nenhum aluno encontrado para "${busca.trim()}".` : "Nenhum aluno cadastrado ainda."}
              </p>
            )}

            <div className="alunos-aba-lista">
              {dados.alunos.map(aluno => {
                const { aluno_id, nome, apelido, sexo, foto, criado_em, tem_celular } = aluno;
                const editando = aberto === aluno_id;
                return (
                  <div key={aluno_id} className={`aluno-aba-item ${editando ? "aberto" : ""}`}>
                    <button type="button" className="aluno-aba-linha" aria-expanded={editando}
                      onClick={() => setAberto(editando ? null : aluno_id)}>
                      <Avatar foto={foto} nome={nome} />
                      <span className="aluno-aba-texto">
                        <span className="aluno-aba-nome">{nome}{apelido && <span className="aluno-aba-apelido"> ({apelido})</span>}</span>
                        <span className="aluno-aba-sub">
                          {[categoria(sexo)?.ranking ?? "Sem ranking",
                            tem_celular ? criado_em && `desde ${criado_em}` : "ainda não entrou"].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <ChevronDown size={18} className={editando ? "backup-seta aberta" : "backup-seta"} aria-hidden="true" />
                    </button>
                    {editando && (
                      <EditarAluno aluno={aluno} onFechar={() => setAberto(null)}
                        onSalvo={campos => atualizar(aluno_id, campos)} onRemovido={removido} />
                    )}
                  </div>
                );
              })}
            </div>

            {dados.pages > 1 && (
              <div className="alunos-paginacao">
                <button className="pag-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Anterior</button>
                <span className="pag-info">{page} / {dados.pages}</span>
                <button className="pag-btn" disabled={page >= dados.pages} onClick={() => setPage(p => p + 1)}>Próxima →</button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
