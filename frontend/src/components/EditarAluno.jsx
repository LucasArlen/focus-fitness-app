import { useState } from "react";
import { KeyRound } from "lucide-react";
import { gerarCodigoAcessoAdmin, putApelidoAluno, putSexoAluno, removerAluno } from "../api/aluno";
import { CATEGORIAS } from "../utils/categorias";
import Opcoes from "./Opcoes";

/**
 * Edição de um aluno pelo admin (aba Alunos e Chamada): apelido, ranking e
 * código para entrar em outro celular. Nada muda até tocar em Salvar.
 * `onRemovido` (só na aba Alunos): mostra "Remover aluno", com confirmação.
 */
export default function EditarAluno({ aluno, onSalvo, onFechar, onRemovido }) {
  const [apelido, setApelido]   = useState(aluno.apelido || "");
  const [sexo, setSexo]         = useState(aluno.sexo || null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro]         = useState("");
  const [codigo, setCodigo]     = useState("");
  const [gerando, setGerando]   = useState(false);
  const [erroCodigo, setErroCodigo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [removendo, setRemovendo]     = useState(false);
  const [erroRemover, setErroRemover] = useState("");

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

  async function remover() {
    setRemovendo(true);
    setErroRemover("");
    try {
      await removerAluno(aluno.aluno_id);
      onRemovido();
    } catch (err) {
      setErroRemover(err.message || "Não foi possível remover. Tente de novo.");
      setRemovendo(false);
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
      <label className="campo">
        <span className="campo-rotulo">Apelido</span>
        <input className="cred-input" value={apelido} maxLength={30} autoComplete="off"
          placeholder="Opcional" disabled={salvando} onChange={e => setApelido(e.target.value)} />
        <span className="campo-dica">Aparece junto do nome no ranking.</span>
      </label>

      <div className="campo">
        <span className="campo-rotulo">Ranking</span>
        <Opcoes rotulo={`Ranking de ${aluno.nome}`} valor={sexo} onEscolher={setSexo} disabled={salvando}
          opcoes={CATEGORIAS.map(c => ({ id: c.id, label: c.ranking }))} />
      </div>

      {erro && <p role="alert" className="cred-feedback erro">{erro}</p>}

      <div className="form-acoes">
        <button type="button" className="btn-contorno" onClick={onFechar} disabled={salvando}>Cancelar</button>
        <button type="submit" className="btn-publicar" disabled={salvando || !(mudouApelido || mudouSexo)}>
          {salvando ? "Salvando..." : "Salvar"}
        </button>
      </div>

      <div className="editar-aluno-acesso">
        {codigo ? (
          <div role="status">
            <p className="campo-rotulo">Código de acesso</p>
            <p className="editar-aluno-codigo">{codigo.replace(/(\d{3})(\d{3})/, "$1 $2")}</p>
            <p className="campo-dica">{primeiroNome} digita no celular novo, junto com o nome. Vale 15 min, uma vez.</p>
          </div>
        ) : (
          <>
            <div>
              <p className="campo-rotulo">Trocou de celular?</p>
              <p className="campo-dica">Gere um código para {primeiroNome} entrar no aparelho novo.</p>
            </div>
            <button type="button" className="btn-contorno" onClick={gerarCodigo} disabled={gerando}>
              <KeyRound size={15} aria-hidden="true" /> {gerando ? "Gerando..." : "Gerar código"}
            </button>
          </>
        )}
        {erroCodigo && <p role="alert" className="cred-feedback erro">{erroCodigo}</p>}
      </div>

      {onRemovido && !confirmando && (
        <button type="button" className="remover-aluno" onClick={() => setConfirmando(true)}>Remover aluno</button>
      )}
      {onRemovido && confirmando && (
        <div className="remover-confirmar" role="alertdialog" aria-label={`Remover ${aluno.nome}`}>
          <p className="campo-rotulo">Remover {aluno.nome}?</p>
          <p className="campo-dica">Apaga também os resultados e as presenças. Não dá para desfazer.</p>
          {erroRemover && <p role="alert" className="cred-feedback erro">{erroRemover}</p>}
          <div className="form-acoes">
            <button type="button" className="btn-contorno" onClick={() => setConfirmando(false)} disabled={removendo}>Cancelar</button>
            <button type="button" className="perfil-danger-btn" onClick={remover} disabled={removendo}>
              {removendo ? "Removendo..." : "Remover"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
