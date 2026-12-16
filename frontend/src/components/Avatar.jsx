import { useState } from "react";

/** Foto redonda do aluno; sem foto (ou se ela não abrir), a inicial do nome. */
export default function Avatar({ foto, nome, tamanho = 40 }) {
  const [falhou, setFalhou] = useState(null);   // endereço que não abriu
  return (
    <span className="avatar" aria-hidden="true"
      style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.4) }}>
      {foto && foto !== falhou
        ? <img src={foto} alt="" loading="lazy" onError={() => setFalhou(foto)} />
        : (nome || "?").trim()[0]?.toUpperCase()}
    </span>
  );
}
