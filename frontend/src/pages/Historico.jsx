import { useEffect, useState } from "react";
import { getMeuHistorico, getTreino } from "../api/ranking";
import { capitalizar } from "../utils/texto";
import { WifiOff, CalendarDays, Check, ChevronDown, Hourglass, Trophy } from "lucide-react";
import Medalha from "../components/Medalha";
import PageHeader from "../components/PageHeader";
import { comUnidade, ordenarPontuacoes } from "../utils/desafio";
import { blocosPara, categoria } from "../utils/categorias";

function fmt(data) {
  const [a, m, d] = data.split("-");
  return capitalizar(new Date(Number(a), Number(m) - 1, Number(d))
    .toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }));
}

export default function Historico({ alunoId, sexo, onLogoStart, onLogoEnd }) {
  const [lista, setLista]             = useState([]);
  const [estado, setEstado]           = useState("carregando");
  const [expandido, setExpandido]     = useState(null);
  const [treinoCache, setTreinoCache] = useState({});
  const [carregandoId, setCarregandoId] = useState(null);

  useEffect(() => {
    getMeuHistorico()
      .then(h => { setLista(h); setEstado("ok"); })
      .catch(() => setEstado("erro"));
  }, [alunoId]);

  async function toggle(id) {
    if (expandido === id) { setExpandido(null); return; }
    setExpandido(id);
    if (treinoCache[id]) return;
    setCarregandoId(id);
    try {
      const t = await getTreino(id);
      setTreinoCache(prev => ({ ...prev, [id]: t }));
    } catch { /* ignora */ }
    finally { setCarregandoId(null); }
  }

  return (
    <div className="page">
      <PageHeader titulo="Histórico" onLogoStart={onLogoStart} onLogoEnd={onLogoEnd} />

      <main className="feed">
        {estado === "carregando" && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><Hourglass size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Carregando...</p>
          </div>
        )}

        {estado === "erro" && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><WifiOff size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Sem conexão</p>
            <p className="estado-vazio-sub">Verifique sua internet e tente novamente.</p>
          </div>
        )}

        {estado === "ok" && lista.length === 0 && (
          <div className="estado-vazio">
            <span className="estado-vazio-icon"><CalendarDays size="1em" aria-hidden="true" /></span>
            <p className="estado-vazio-titulo">Nenhum treino ainda</p>
            <p className="estado-vazio-sub">Os treinos publicados vão aparecer aqui.</p>
          </div>
        )}

        {estado === "ok" && lista.map(item => {
          const aberto     = expandido === item.id;
          const treino     = treinoCache[item.id];
          const carregando = carregandoId === item.id;

          const meuResultado = treino?.desafio?.pontuacoes?.find(
            p => alunoId && p.aluno_id === alunoId
          );

          // presente: null = sem info (aluno não logado), true/false = presença confirmada
          const presencaIcon = item.presente === true
            ? <span className="hist-presenca presente" role="img" aria-label="Você treinou"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>
            : item.presente === false
            ? <span className="hist-presenca ausente" role="img" aria-label="Você não veio" />
            : null;

          return (
            <div key={item.id} className="bloco-card hist-card">
              <button type="button" className="hist-row" aria-expanded={aberto} onClick={() => toggle(item.id)}>
                {presencaIcon}
                <div className="hist-info">
                  <p className="hist-data">{fmt(item.data)}</p>
                  <p className="hist-blocos">
                    {item.separado && !sexo
                      ? "Homens e mulheres"
                      : `${item.total_blocos} bloco${item.total_blocos !== 1 ? "s" : ""} · ${item.total_exercicios} exercício${item.total_exercicios !== 1 ? "s" : ""}`}
                  </p>
                </div>
                <div className="hist-lado">
                  {item.desafio_nome && (
                    <span className="hist-desafio"><Trophy size={11} aria-hidden="true" /> {item.desafio_nome}</span>
                  )}
                  {item.meu_resultado && (
                    <span className="hist-meu-resultado">{comUnidade(item.meu_resultado, item.desafio_menor_melhor)}</span>
                  )}
                </div>
                <ChevronDown size={18} className={aberto ? "backup-seta aberta" : "backup-seta"} aria-hidden="true" />
              </button>

              {aberto && (
                <div className="hist-detalhe">
                  {carregando && <p className="estado-hint" style={{ padding: "14px 16px" }}>Carregando...</p>}

                  {!carregando && !treino && <p className="estado-hint" style={{ padding: "14px 16px" }}>Não deu para abrir este treino. Verifique sua internet.</p>}

                  {!carregando && treino && (
                    <>
                      {treino.desafio && (
                        <div className="hist-desafio-detalhe">
                          <span className="hist-desafio-titulo"><Trophy size={13} aria-hidden="true" /> {treino.desafio.nome}</span>
                          {meuResultado ? (
                            <div className="hist-desafio-resultado">
                              <span className="hist-resultado-label">Seu resultado</span>
                              <span className="hist-resultado-valor">{comUnidade(meuResultado.valor, treino.desafio.menor_melhor)}</span>
                              {(() => {
                                const sorted = ordenarPontuacoes(
                                  treino.desafio.pontuacoes.filter(p => (p.sexo || null) === (meuResultado.sexo || null)),
                                  treino.desafio.menor_melhor);
                                const pos = sorted.findIndex(
                                  p => alunoId && p.aluno_id === alunoId
                                );
                                const medalha = pos >= 0 && pos < 3 ? <Medalha pos={pos} /> : null;
                                return (
                                  <span className="hist-resultado-pos">
                                    {medalha ?? `${pos + 1}º`} de {sorted.length}{meuResultado.sexo && ` · ${categoria(meuResultado.sexo)?.ranking}`}
                                  </span>
                                );
                              })()}
                            </div>
                          ) : (
                            <p className="hist-desafio-sem-resultado">Você não participou deste desafio.</p>
                          )}
                        </div>
                      )}

                      {blocosPara(treino.blocos, sexo).map(b => (
                        <div key={b.id} className="hist-bloco">
                          <p className="hist-bloco-nome">{b.nome}{!sexo && b.publico && ` · ${categoria(b.publico).plural}`}</p>
                          {b.linhas.map(l => (
                            <div key={l.id} className="hist-linha">
                              <span className="hist-exercicio">{l.exercicio}</span>
                              <span className="hist-serie">{l.serie}</span>
                              {l.dropset && <span className="dropset-tag" title="Reduza o peso e continue sem pausa">Drop set</span>}
                            </div>
                          ))}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </main>
    </div>
  );
}
