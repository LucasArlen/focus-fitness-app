import { useState } from "react";
import { updatePerfil } from "../api/aluno";
import { CATEGORIAS } from "../utils/categorias";
import Opcoes from "./Opcoes";

/** Pergunta única para quem já tinha conta antes de o treino e o ranking serem separados. */
export default function EscolherCategoria({ onEscolher }) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function escolher(sexo) {
    setSalvando(true);
    setErro("");
    try {
      await updatePerfil({ sexo });
      onEscolher(sexo);
    } catch (err) {
      setErro(err.message || "Não foi possível salvar. Tente de novo.");
      setSalvando(false);
    }
  }

  return (
    <div className="inicio-card escolher-categoria">
      <p className="escolher-categoria-titulo">Qual treino e ranking você segue?</p>
      <Opcoes rotulo="Categoria" valor={null} disabled={salvando} onEscolher={escolher}
        opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
      <p className="inicio-card-sub">Escolha uma vez. Para corrigir depois, fale com o instrutor.</p>
      {erro && <p role="alert" className="cred-feedback erro">{erro}</p>}
    </div>
  );
}
