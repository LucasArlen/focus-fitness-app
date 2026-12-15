/**
 * Primeira letra maiúscula, resto como está.
 * Use em vez de `text-transform: capitalize`, que deixa "15 De Dezembro"
 * (em português, "de" e nomes de mês ficam minúsculos no meio da frase).
 */
export function capitalizar(texto) {
  if (!texto) return texto;
  return texto.charAt(0).toLocaleUpperCase("pt-BR") + texto.slice(1);
}
