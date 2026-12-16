import { useEffect, useState } from "react";
import { getFotosRanking } from "../api/ranking";

/** { aluno_id: endereço da foto } de quem já apareceu em algum ranking. */
export default function useFotosRanking() {
  const [fotos, setFotos] = useState({});
  useEffect(() => {
    let ativo = true;
    getFotosRanking()
      .then(f => { if (ativo) setFotos(f ?? {}); })
      .catch(() => {});                       // sem as fotos, o ranking mostra as iniciais
    return () => { ativo = false; };
  }, []);
  return fotos;
}
