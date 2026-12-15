/** Renderiza um ícone lucide vindo de um mapa (ex.: STATUS_ICONE[status]) no tamanho do texto. */
export default function Icone({ de: Componente, ...props }) {
  return Componente ? <Componente size="1em" aria-hidden="true" {...props} /> : null;
}
