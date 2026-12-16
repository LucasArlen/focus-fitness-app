import { useEffect, useState } from "react";
import { KeyRound, Pencil, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import { gerarCodigoAcessoAdmin, putSexoAluno } from "../api/aluno";
import PageHeader from "../components/PageHeader";
import ConviteCard from "../components/ConviteCard";
import Opcoes from "../components/Opcoes";
import { CATEGORIAS, categoria } from "../utils/categorias";

/**
 * Aba "Alunos" do admin: convite de novos alunos + lista completa
 * (busca, apelido, categoria e código de acesso para celular novo).
 * A presença do dia continua no Modo Aula.
 */
export default function AdminAlunosAba() {
  const [busca,      setBusca]      = useState("");
  const [page,       setPage]       = useState(1);
  const [dados,      setDados]      = useState({ alunos: [], total: 0, pages: 1 });
  const [carregando, setCarregando] = useState(true);
  const [editando,   setEditando]   = useState(null);   // nome do aluno com apelido em edição
  const [apelidoTmp, setApelidoTmp] = useState("");
  const [codigos,    setCodigos]    = useState({});     // { nome: "123456" | "erro" }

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
  }, [busca, page]);

  async function salvarApelido(aluno_id) {
    try {
      await apiFetch(`/admin/alunos/id/${aluno_id}/apelido`, {
        method: "PUT",
        body: JSON.stringify({ apelido: apelidoTmp.trim() || null }),
      });
      setDados(d => ({ ...d, alunos: d.alunos.map(a => a.aluno_id === aluno_id ? { ...a, apelido: apelidoTmp.trim() || null } : a) }));
      setEditando(null);
    } catch { /* silencioso */ }
  }

  async function salvarSexo(aluno_id, sexo) {
    try {
      await putSexoAluno(aluno_id, sexo);
      setDados(d => ({ ...d, alunos: d.alunos.map(a => a.aluno_id === aluno_id ? { ...a, sexo } : a) }));
    } catch (err) { window.alert(err.message); }
  }

  async function gerarCodigo(nome, aluno_id) {
    if (!window.confirm(`Gerar código de acesso para ${nome}?\n\nCom ele, ${nome} entra em um celular novo. Vale 15 min, uma vez.`)) return;
    try {
      const r = await gerarCodigoAcessoAdmin(aluno_id);
      setCodigos(c => ({ ...c, [nome]: r.codigo }));
    } catch {
      setCodigos(c => ({ ...c, [nome]: "erro" }));
    }
  }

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
              {dados.alunos.map(({ aluno_id, nome, apelido, sexo, criado_em, tem_celular }) => (
                <div key={nome} className="aluno-aba-item">
                  <div className="chamada-info">
                    <span className="chamada-nome">{nome}</span>
                    {editando === nome ? (
                      <>
                      <div className="chamada-apelido-edit">
                        <input
                          className="chamada-apelido-input"
                          value={apelidoTmp}
                          onChange={e => setApelidoTmp(e.target.value)}
                          placeholder="ex: Lucas 1"
                          maxLength={30}
                          autoFocus
                          onKeyDown={e => {
                            if (e.key === "Enter") salvarApelido(aluno_id);
                            if (e.key === "Escape") setEditando(null);
                          }}
                        />
                        <button className="chamada-apelido-ok" onClick={() => salvarApelido(aluno_id)}>✓</button>
                        <button className="chamada-apelido-cancel" onClick={() => setEditando(null)}>✕</button>
                      </div>
                      <Opcoes pequeno rotulo={`Categoria de ${nome}`} valor={sexo}
                        onEscolher={novo => salvarSexo(aluno_id, novo)}
                        opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
                      </>
                    ) : (
                      <span className="apelido-sub">
                        {[apelido, categoria(sexo)?.ranking ?? "sem categoria", criado_em && `desde ${criado_em}`, !tem_celular && "sem acesso ainda"].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    {codigos[nome] && (
                      <span className="chamada-codigo">
                        {codigos[nome] === "erro"
                          ? "Erro ao gerar código"
                          : <>Código de acesso: <strong>{codigos[nome].replace(/(\d{3})(\d{3})/, "$1 $2")}</strong> · 15 min</>}
                      </span>
                    )}
                  </div>
                  <div className="chamada-right">
                    <button className="chamada-edit-apelido" title="Editar apelido e categoria"
                      onClick={() => { setEditando(nome); setApelidoTmp(apelido || ""); }}>
                      <Pencil size={14} />
                    </button>
                    <button className="chamada-edit-apelido" title="Gerar código de acesso (celular novo)"
                      onClick={() => gerarCodigo(nome, aluno_id)}>
                      <KeyRound size={14} />
                    </button>
                  </div>
                </div>
              ))}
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
