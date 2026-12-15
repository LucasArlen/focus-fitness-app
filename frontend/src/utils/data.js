/**
 * Datas no fuso do aparelho (horário da academia).
 * Não use `toISOString()` para isso: ele converte para UTC, e às 21h no
 * Brasil já é "amanhã" — o dia, o mês e a frequência saem errados à noite.
 */
const dois = n => String(n).padStart(2, "0");

/** "AAAA-MM-DD" do dia local. */
export function dataLocal(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** "AAAA-MM" do mês local. */
export function mesLocal(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
}

/** "AAAA-MM-DD" daqui a `dias` dias. */
export function dataDaquiA(dias, d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias);
  return dataLocal(x);
}
