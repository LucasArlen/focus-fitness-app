import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { getContato } from "../api/contato";
import { INSTALADO, IOS } from "../utils/instalacao";

function linkWhatsapp(numero, nome) {
  const aparelho = IOS ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Computador";
  const texto = [
    "Oi! Achei um problema no app da Focus Fitness.",
    "",
    `Nome: ${nome}`,
    `Aparelho: ${aparelho}, ${INSTALADO ? "app instalado" : "pelo navegador"}`,
    "O que aconteceu: ",
  ].join("\n");
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

/** Abre o WhatsApp com a mensagem começada. Sem número definido em Ajustes, não aparece. */
export default function RelatarProblema({ nome }) {
  const [numero, setNumero] = useState("");
  useEffect(() => { getContato().then(c => setNumero(c.whatsapp)).catch(() => {}); }, []);
  if (!numero) return null;
  return (
    <a className="relatar-problema" href={linkWhatsapp(numero, nome)} target="_blank" rel="noopener noreferrer">
      <MessageCircle size={15} aria-hidden="true" /> Relatar um problema
    </a>
  );
}
