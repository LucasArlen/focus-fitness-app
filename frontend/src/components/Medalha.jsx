/**
 * Selo de 1º/2º/3º lugar (ouro, prata, bronze) no lugar dos emojis 🥇🥈🥉.
 * Tamanho = font-size do elemento pai (1em), como o emoji que ele substitui.
 */
export default function Medalha({ pos }) {
  const lugar = pos + 1;
  return (
    <span className={`medalha-selo medalha-${lugar}`} role="img" aria-label={`${lugar}º lugar`}>
      <span>{lugar}</span>
    </span>
  );
}
