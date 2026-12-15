/**
 * Valores de desafio (mesma regra do backend, em backend/valores.py).
 * Reps/carga: "87", "87 reps", "12,5". Tempo: "3:45" (3min45s), "1:02:30".
 */
export function valorNumerico(valor) {
  const v = String(valor ?? "").trim().replace(",", ".");
  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(v)) {
    return v.split(":").reduce((seg, parte) => seg * 60 + parseFloat(parte), 0);
  }
  const m = v.match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

/** Do melhor para o pior. Em desafio de tempo (menorMelhor) o menor vence; sem valor vai pro fim. */
export function ordenarPontuacoes(pontuacoes, menorMelhor = false) {
  const lista = [...(pontuacoes ?? [])];
  if (menorMelhor) {
    return lista.sort((a, b) => {
      const va = valorNumerico(a.valor), vb = valorNumerico(b.valor);
      if (va <= 0 || vb <= 0) return (va <= 0) - (vb <= 0);
      return va - vb;
    });
  }
  return lista.sort((a, b) => valorNumerico(b.valor) - valorNumerico(a.valor));
}

/** Melhor entre dois valores, conforme o tipo do desafio. */
export const melhorValor = (a, b, menorMelhor) => (menorMelhor ? Math.min(a, b) : Math.max(a, b));

/** Valor para exibir: tempo como digitado; número com "reps". */
export const comUnidade = (valor, menorMelhor) => (menorMelhor ? String(valor) : `${valor} reps`);
