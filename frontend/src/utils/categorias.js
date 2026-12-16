/**
 * "M" (homens / masculino) e "F" (mulheres / feminino).
 * Bloco: sem valor = treino único do dia; com valor = dia com dois treinos.
 * Aluno: ranking em que entra, definido pelo instrutor; sem valor = ainda não definido.
 */
export const CATEGORIAS = [
  { id: "M", plural: "Homens",   ranking: "Masculino" },
  { id: "F", plural: "Mulheres", ranking: "Feminino" },
];
const SEM = { id: "sem", plural: "Sem categoria", ranking: "Sem categoria" };

export const categoria = (id) => CATEGORIAS.find(c => c.id === id);

/** Blocos que valem para a categoria; sem categoria, todos. */
export const blocosPara = (blocos, sexo) => sexo ? blocos.filter(b => !b.publico || b.publico === sexo) : blocos;

/** O dia tem dois treinos, um para homens e outro para mulheres? */
export const temSeparacao = (blocos) => (blocos ?? []).some(b => b.publico);

/** Itens de ranking da categoria ("M", "F" ou "sem"); sem categoria escolhida, todos. */
export const itensDe = (itens, grupo) => grupo ? (itens ?? []).filter(i => (i.sexo || "sem") === grupo) : (itens ?? []);

/**
 * Rankings a mostrar. Vazio = ninguém tem categoria ainda: fica um ranking só, como antes.
 * "Sem categoria" só aparece enquanto houver alguém sem definir.
 */
export function gruposDoRanking(...listas) {
  const itens = listas.flat();
  if (!itens.some(i => i.sexo)) return [];
  return itens.some(i => !i.sexo) ? [...CATEGORIAS, SEM] : CATEGORIAS;
}

/** "Homens 40 kg · Mulheres 25 kg", ou só a carga de quem está vendo. */
export function textoCarga(desafio, sexo) {
  if (!desafio) return "";
  const cargas = { M: desafio.carga_m, F: desafio.carga_f };
  if (sexo && cargas[sexo]) return `Sua carga: ${cargas[sexo]}`;
  return CATEGORIAS.filter(c => cargas[c.id]).map(c => `${c.plural} ${cargas[c.id]}`).join(" · ");
}
