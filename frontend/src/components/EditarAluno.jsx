import { useState } from "react";
import { KeyRound } from "lucide-react";
import { gerarCodigoAcessoAdmin, putApelidoAluno, putSexoAluno } from "../api/aluno";
import { CATEGORIAS } from "../utils/categorias";
import Opcoes from "./Opcoes";

/**
 * Edição de um aluno pelo admin (aba Alunos e Chamada): apelido, ranking e
 * código para entrar em outro celular. Nada muda até tocar em Salvar.
 */
export default function EditarAluno({ aluno, onSalvo, onFechar }) {
  const [apelido, setApelido]   = useState(aluno.apelido || "");
  const [sexo, setSexo]         = useState(aluno.sexo || null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro]         = useState("");
  const [codigo, setCodigo]     = useState("");
  const [gerando, setGerando]   = useState(false);
  const [erroCodigo, setErroCodigo] = useState("");

  const novoApelido  = apelido.trim() || null;
  const mudouApelido = novoApelido !== (aluno.apelido || null);
  const mudouSexo    = sexo !== (aluno.sexo || null);
  const primeiroNome = aluno.nome.split(" ")[0];

  async function salvar(e) {
    e.preventDefault();
    if (salvando || !(mudouApelido || mudouSexo)) return;
    setSalvando(true);
    setErro("");
    try {
      if (mudouApelido) {
        await putApelidoAluno(aluno.aluno_id, novoApelido);
        onSalvo({ apelido: novoApelido });
      }
      if (mudouSexo) {
        await putSexoAluno(aluno.aluno_id, sexo);
        onSalvo({ sexo });
      }
      onFechar();
    } catch (err) {
      setErro(err.message || "Não foi possível salvar. Tente de novo.");
      setSalvando(false);
    }
  }

  async function gerarCodigo() {
    setGerando(true);
    setErroCodigo("");
    try {
      setCodigo((await gerarCodigoAcessoAdmin(aluno.aluno_id)).codigo);
    } catch (err) {
      setErroCodigo(err.message || "Não foi possível gerar o código.");
    } finally {
      setGerando(false);
    }
  }

  return (
    <form className="editar-aluno" onSubmit={salvar}>
      <label className="editar-aluno-campo">
        <span className="editar-aluno-rotulo">Apelido</span>
        <input className="cred-input" value={apelido} maxLength={30} autoComplete="off"
          placeholder="Opcional" disabled={salvando} onChange={e => setApelido(e.target.value)} />
        <span className="editar-aluno-dica">Aparece junto do nome no ranking.</span>
      </label>

      <div className="editar-aluno-campo">
        <span className="editar-aluno-rotulo">Ranking</span>
        <Opcoes rotulo={`Ranking de ${aluno.nome}`} valor={sexo} onEscolher={setSexo} disabled={salvando}
          opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
      </div>

      {erro && <p role="alert" className="cred-feedback erro">{erro}</p>}

      <div className="editar-aluno-acoes">
        <button type="button" className="btn-contorno" onClick={onFechar} disabled={salvando}>Cancelar</button>
        <button type="submit" className="btn-publicar" disabled={salvando || !(mudouApelido || mudouSexo)}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>

      <div className="editar-aluno-acesso">
        {codigo ? (
          <div role="status">
            <p className="editar-aluno-rotulo">Código de acesso</p>
            <p className="editar-aluno-codigo">{codigo.replace(/(\d{3})(\d{3})/, "$1 $2")}</p>
            <p className="editar-aluno-dica">{primeiroNome} digita no celular novo, junto com o nome. Vale 15 min, uma vez.</p>
          </div>
        ) : (
          <>
            <div>
              <p className="editar-aluno-rotulo">Trocou de celular?</p>
              <p className="editar-aluno-dica">Gere um código para {primeiroNome} entrar no aparelho novo.</p>
            </div>
            <button type="button" className="btn-contorno" onClick={gerarCodigo} disabled={gerando}>
              <KeyRound size={15} aria-hidden="true" /> {gerando ? "Gerando..." : "Gerar código"}
            </button>
          </>
        )}
        {erroCodigo && <p role="alert" className="cred-feedback erro">{erroCodigo}</p>}
      </div>
    </form>
  );
}
