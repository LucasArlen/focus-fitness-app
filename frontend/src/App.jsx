import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Hoje from "./pages/Hoje";
import Admin from "./pages/Admin";
import AdminDashboard from "./pages/AdminDashboard";
import AdminDesafio from "./pages/AdminDesafio";
import AdminAlunos from "./pages/AdminAlunos";
import AdminModoAula from "./pages/AdminModoAula";
import Historico from "./pages/Historico";
import Login from "./pages/Login";
import Onboarding from "./components/Onboarding";
import Perfil from "./pages/Perfil";
import Avisos from "./pages/Avisos";
import Inicio from "./pages/Inicio";
import AdminAlunosAba from "./pages/AdminAlunosAba";
import AdminAjustes from "./pages/AdminAjustes";
import { useAluno, useFrequencia } from "./hooks/useAluno";
import useRetorno from "./hooks/useRetorno";
import { cadastrarAluno, getPerfil, renovarToken } from "./api/aluno";
import { ADMIN_SESSAO_EXPIRADA, SESSAO_EXPIRADA } from "./api/client";
import { sincronizarPush } from "./api/push";
import AvisoConexao from "./components/AvisoConexao";
import InstallBanner from "./components/InstallBanner";
import { Sun, Moon } from "lucide-react";

const IconInicio = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
  </svg>
);

const IconTreino = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20 3H4v2h16V3zm0 4H4v2h16V7zm0 4H4v2h16v-2zm0 4H4v2h16v-2zm0 4H4v2h16v-2z"/>
  </svg>
);

const IconAdmin = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
  </svg>
);

const IconDesafio = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 5h-2V3H7v2H5C3.9 5 3 5.9 3 7v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0011 16.9V19H7v2h10v-2h-4v-2.1a5.01 5.01 0 003.61-2.96C19.08 13.63 21 11.55 21 9V7c0-1.1-.9-2-2-2zm-2 4a3 3 0 01-3 3V7h3v2zM5 9V7h3v3a3 3 0 01-3-3z"/>
  </svg>
);

const IconHistorico = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M13 3a9 9 0 00-9 9H1l3.89 3.89.07.14L9 12H6a7 7 0 117 7c-1.93 0-3.68-.79-4.94-2.06L6.64 18.36A8.955 8.955 0 0013 21a9 9 0 000-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>
  </svg>
);

const IconAvisos = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M18 17v-6c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v6H4v2h16v-2h-2zm-2 0H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6zm-4 5c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2z"/>
  </svg>
);

const IconAlunos = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
  </svg>
);

const IconAjustes = () => (
  <svg className="nav-icon" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.488.488 0 00-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
  </svg>
);

function useTema() {
  const [claro, setClaro] = useState(() => localStorage.getItem("tema") === "claro");
  useLayoutEffect(() => {          // antes de pintar: sem piscar o tema escuro ao abrir
    document.documentElement.classList.toggle("tema-claro", claro);
  }, [claro]);
  function toggle() {
    setClaro(v => {
      const novo = !v;
      localStorage.setItem("tema", novo ? "claro" : "escuro");
      return novo;
    });
  }
  return { claro, toggle };
}

// Dia do treino pedido pela notificação (?dia=AAAA-MM-DD), lido antes de limpar a URL.
const DIA_DA_NOTIFICACAO = new URLSearchParams(window.location.search).get("dia");

// Tela pedida pela notificação (?tela=treino|desafio|avisos): abre nela e limpa a URL.
const TELAS_DA_NOTIFICACAO = ["treino", "desafio", "avisos", "inicio"];
function telaDaUrl() {
  const params = new URLSearchParams(window.location.search);
  const tela = params.get("tela");
  if (!tela) return null;
  params.delete("tela");
  params.delete("dia");
  window.history.replaceState({}, "", window.location.pathname + (params.toString() ? "?" + params : ""));
  return TELAS_DA_NOTIFICACAO.includes(tela) ? tela : null;
}

export default function App() {
  const [view, setView]           = useState(() => {
    const admin = localStorage.getItem("role") === "admin";
    const tela = telaDaUrl();
    if (tela && !(admin && tela === "treino")) return tela;   // admin não tem aba Treino
    return admin ? "admin" : "inicio";
  });
  const [diaTreino, setDiaTreino] = useState(DIA_DA_NOTIFICACAO);   // treino aberto: o de amanhã, ou null = hoje
  const [lancamento, setLancamento] = useState(null);
  const [adminView, setAdminView] = useState("dashboard");
  const [dataEditor, setDataEditor] = useState(null);   // dia tocado no calendário do Painel; null = hoje
  const [role, setRole]           = useState(() => localStorage.getItem("role") || "guest");
  const { nome, apelido, foto, sexo, alunoId, salvar, salvarApelido, salvarFoto, limpar } = useAluno();
  const { claro, toggle: toggleTema } = useTema();
  const pressTimer                = useRef(null);

  const isAdmin = role === "admin";
  const versao = useRetorno(isAdmin);   // key das telas que só mostram dados

  // Notificações: se a permissão já foi dada, confirma a inscrição a cada abertura
  // (corrige celulares inscritos quando o envio estava quebrado ou após "apagar dados").
  // Ao entrar como aluno, reinscreve para o servidor ligar este celular ao aluno (notificação pessoal).
  useEffect(() => { sincronizarPush(); }, [alunoId]);

  const frequencia = useFrequencia(isAdmin ? null : alunoId, view);

  // Sessão do aluno: renova o token a cada abertura (validade deslizante de 90 dias)
  // e volta ao onboarding se a sessão não puder ser recuperada.
  useEffect(() => {
    if (isAdmin || !nome) return;
    const convite = localStorage.getItem("invite_code");
    const pedido = localStorage.getItem("aluno_token")
      ? renovarToken()
      : convite ? cadastrarAluno(nome, convite) : Promise.reject();
    let ativo = true;
    pedido
      .then(r => { if (ativo) salvar(r); })
      .catch(() => {});
    return () => { ativo = false; };
  }, [isAdmin, nome, salvar]);

  // Foto e apelido vêm do servidor ao abrir: celular novo ou apelido trocado pelo instrutor
  // aparecem no Início sem precisar passar pelo Perfil.
  useEffect(() => {
    if (isAdmin || !alunoId) return;
    let ativo = true;
    getPerfil()
      .then(p => { if (ativo) { salvarApelido(p.apelido); salvarFoto(p.foto); } })
      .catch(() => {});                       // sem internet: fica o que está salvo
    return () => { ativo = false; };
  }, [isAdmin, alunoId, salvarApelido, salvarFoto]);

  useEffect(() => {
    const expirou = () => limpar();
    window.addEventListener(SESSAO_EXPIRADA, expirou);
    return () => window.removeEventListener(SESSAO_EXPIRADA, expirou);
  }, [limpar]);

  // Login de admin expirou (7 dias) ou a senha foi trocada em outro aparelho:
  // volta para a tela de login do admin em vez de deixar as telas falhando.
  useEffect(() => {
    function adminExpirou() {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      setRole("guest");
      setView("admin");
      setAdminView("dashboard");
    }
    window.addEventListener(ADMIN_SESSAO_EXPIRADA, adminExpirou);
    return () => window.removeEventListener(ADMIN_SESSAO_EXPIRADA, adminExpirou);
  }, []);

  function onLiberado(resultado) {
    limpar();
    localStorage.removeItem("invite_code");
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    setLancamento(resultado);
    setRole("guest");
    setView("admin");
    setAdminView("dashboard");
  }

  function onLogin(newRole) {
    setLancamento(null);
    setRole(newRole);
    setView("admin");
    setAdminView("dashboard");
  }

  function onLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    setRole("guest");
    setView("inicio");
    setAdminView("dashboard");
  }

  // Segurar o logo 1.5s → abre login admin
  function logoStart(e) {
    e.preventDefault(); // bloqueia seleção de texto no mobile
    pressTimer.current = setTimeout(() => setView("admin"), 1500);
  }
  function logoEnd() {
    clearTimeout(pressTimer.current);
  }

  // Onboarding: só para não-admins sem nome salvo e sem intenção de acessar o admin
  // onAdmin: gesto de segurar logo → muda view para "admin" e sai do onboarding
  if (!isAdmin && !nome && view !== "admin") {
    return (
      <Onboarding
        onConfirm={salvar}
        onAdmin={() => setView("admin")}
      />
    );
  }

  // Abas: admin só aparece na nav se já estiver logado como admin
  const TABS = isAdmin
    ? [
        { id: "admin",        label: "Painel",  Icon: IconAdmin },
        { id: "alunos-admin", label: "Alunos",  Icon: IconAlunos },
        { id: "desafio",      label: "Desafio", Icon: IconDesafio },
        { id: "avisos",       label: "Avisos",  Icon: IconAvisos },
        { id: "ajustes",      label: "Ajustes", Icon: IconAjustes },
      ]
    : [
        { id: "treino",    label: "Treino",    Icon: IconTreino },
        { id: "desafio",   label: "Desafio",   Icon: IconDesafio },
        { id: "inicio",    label: "Início",    Icon: IconInicio },
        { id: "avisos",    label: "Avisos",    Icon: IconAvisos },
        { id: "historico", label: "Histórico", Icon: IconHistorico },
      ];

  return (
    <>
      {view === "inicio" && !isAdmin && (
        <Inicio
          key={versao}
          frequencia={frequencia}
          nome={nome}
          apelido={apelido}
          foto={foto}
          sexo={sexo}
          onVerTreino={() => setView("treino")}
          onVerAvisos={() => setView("avisos")}
          onVerPerfil={() => setView("perfil")}
          onLogoStart={logoStart}
          onLogoEnd={logoEnd}
        />
      )}
      {view === "treino"    && (
        <Hoje key={versao} dia={diaTreino} onEscolherDia={setDiaTreino} sexo={isAdmin ? null : sexo} onLogoStart={logoStart} onLogoEnd={logoEnd} onVerDesafio={() => setView("desafio")} />
      )}
      {view === "admin"     && !isAdmin && <Login onLogin={onLogin} lancamento={lancamento} />}
      {view === "admin"     && isAdmin  && adminView === "dashboard" && (
        <AdminDashboard
          key={versao}
          onEditarTreino={data => { setDataEditor(data ?? null); setAdminView("editor"); }}
          onVerAlunos={() => setAdminView("alunos")}
          onModoAula={() => setAdminView("modoaula")}
          onVerComoAluno={() => setView("treino")}
          onIrAjustes={() => setView("ajustes")}
        />
      )}
      {view === "admin"     && isAdmin  && adminView === "editor" && (
        <Admin
          dataInicial={dataEditor}
          onLogout={onLogout}
          onVoltar={() => setAdminView("dashboard")}
        />
      )}
      {view === "admin"     && isAdmin  && adminView === "alunos" && (
        <AdminAlunos
          onVoltar={() => setAdminView("dashboard")}
        />
      )}
      {view === "admin"     && isAdmin  && adminView === "modoaula" && (
        <AdminModoAula
          onVoltar={() => setAdminView("dashboard")}
          onVerAlunos={() => setAdminView("alunos")}
        />
      )}
      {view === "alunos-admin" && isAdmin && <AdminAlunosAba />}
      {view === "ajustes"      && isAdmin && <AdminAjustes onLogout={onLogout} onLiberado={onLiberado} />}
      {view === "avisos"    && <Avisos key={isAdmin ? "admin" : versao} isAdmin={isAdmin} alunoId={isAdmin ? null : alunoId} nomeAluno={nome} onLogoStart={logoStart} onLogoEnd={logoEnd} />}
      {view === "desafio"   && <AdminDesafio key={versao} isAdmin={isAdmin} sexo={isAdmin ? null : sexo} alunoId={isAdmin ? null : alunoId} nomeAluno={nome} freqMes={frequencia?.mes} onLogoStart={logoStart} onLogoEnd={logoEnd} />}
      {view === "historico" && <Historico key={versao} alunoId={alunoId} sexo={sexo} onLogoStart={logoStart} onLogoEnd={logoEnd} />}
      {view === "perfil" && !isAdmin && (
        <Perfil
          alunoId={alunoId}
          frequencia={frequencia}
          nome={nome}
          apelido={apelido}
          foto={foto}
          sexo={sexo}
          onSalvarApelido={salvarApelido}
          onSalvarFoto={salvarFoto}
          onTrocarNome={limpar}
          onVoltar={() => setView("inicio")}
          onLogoStart={logoStart}
          onLogoEnd={logoEnd}
        />
      )}

      <AvisoConexao />
      {!isAdmin && view !== "admin" && <InstallBanner />}

      <button className="tema-toggle" onClick={toggleTema} title="Alternar tema">
        {claro ? <Moon size={18} /> : <Sun size={18} />}
      </button>

      <nav className="bottom-nav">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`nav-btn ${view === id ? "ativo" : ""}`}
            onClick={() => { setView(id); if (id === "admin") setAdminView("dashboard"); }}
          >
            <Icon />
            <span>{label}</span>
            <span className="nav-dot" />
          </button>
        ))}
      </nav>
    </>
  );
}
