/** Escolha única em botões lado a lado. opcoes: [{ id, label }] */
export default function Opcoes({ opcoes, valor, onEscolher, rotulo, disabled = false, pequeno = false }) {
  return (
    <div className={`opcoes ${pequeno ? "opcoes-pequeno" : ""}`} role="group" aria-label={rotulo}>
      {opcoes.map(o => (
        <button key={o.id ?? "todos"} type="button" disabled={disabled}
          className={`opcao ${valor === o.id ? "ativo" : ""}`}
          aria-pressed={valor === o.id}
          onClick={() => onEscolher(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
