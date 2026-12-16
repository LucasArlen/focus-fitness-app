import { useEffect, useState } from "react";
import { getStatus } from "../api/academia";
import { horaCurta } from "./data";

/**
 * Movimento da academia para as telas do aluno: { status, hora } ou null.
 * O prazo é conferido aqui também, porque sem internet a resposta pode ser
 * a cópia guardada no celular. Busca de novo a cada 5 minutos e ao voltar para o app.
 */
export default function useStatusAcademia() {
  const [academia, setAcademia] = useState(null);

  useEffect(() => {
    let vivo = true;
    let ultimo = null;
    const mostrar = () => {
      const vale = ultimo?.ativo && ultimo.expira_em && new Date(ultimo.expira_em) > new Date();
      setAcademia(vale ? { status: ultimo.status, hora: horaCurta(ultimo.atualizado_em) } : null);
    };
    const buscar = () => {
      if (document.visibilityState === "hidden") return;
      getStatus().then(s => { ultimo = s; }).catch(() => {}).finally(() => { if (vivo) mostrar(); });
    };
    buscar();
    const prazo   = setInterval(mostrar, 60_000);
    const relogio = setInterval(buscar, 5 * 60_000);
    document.addEventListener("visibilitychange", buscar);
    return () => {
      vivo = false;
      clearInterval(prazo);
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", buscar);
    };
  }, []);

  return academia;
}
