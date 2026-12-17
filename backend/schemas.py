import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

Sexo = Literal["M", "F"]   # ver categorias.py


class LinhaIn(BaseModel):
    exercicio: str
    serie: str
    dropset: bool = False
    video_url: Optional[str] = None


class LinhaOut(LinhaIn):
    id: int
    model_config = {"from_attributes": True}


class BlocoIn(BaseModel):
    nome: str
    sugestao: bool = False
    publico: Optional[Sexo] = None   # None = todos
    linhas: List[LinhaIn] = []


class BlocoOut(BaseModel):
    id: int
    nome: str
    ordem: int
    sugestao: bool
    publico: Optional[str] = None
    linhas: List[LinhaOut]
    model_config = {"from_attributes": True}


class PontuacaoOut(BaseModel):
    aluno_id: Optional[int] = None
    id: int
    aluno_nome: str
    valor: str
    ordem: int
    sexo: Optional[str] = None
    model_config = {"from_attributes": True}


class DesafioOut(BaseModel):
    id: int
    nome: str
    fechado: bool
    menor_melhor: bool = False
    carga_m: Optional[str] = None
    carga_f: Optional[str] = None
    pontuacoes: List[PontuacaoOut]
    model_config = {"from_attributes": True}


class TreinoIn(BaseModel):
    blocos: List[BlocoIn] = []
    desafio_nome: Optional[str] = ""
    desafio_menor_melhor: bool = False   # desafio de tempo: menor valor vence
    desafio_carga_m: Optional[str] = None
    desafio_carga_f: Optional[str] = None
    data: Optional[datetime.date] = None


class TreinoOut(BaseModel):
    id: int
    data: datetime.date
    publicado: bool
    blocos: List[BlocoOut]
    desafio: Optional[DesafioOut]
    model_config = {"from_attributes": True}


class TreinoResumoOut(BaseModel):
    id: int
    data: datetime.date
    total_blocos: int
    total_exercicios: int
    nomes_blocos: List[str]
    desafio_nome: Optional[str] = None
    desafio_menor_melhor: bool = False
    separado: bool = False               # um treino para homens e outro para mulheres
    meu_resultado: Optional[str] = None
    model_config = {"from_attributes": True}


class ApelidoIn(BaseModel):
    apelido: Optional[str] = None


class RankingMensalItem(BaseModel):
    aluno_id: Optional[int] = None
    sexo: Optional[str] = None
    nome: str
    apelido: Optional[str] = None
    participacoes: int
    total: float
    melhor: float


class StatusOut(BaseModel):
    ativo: bool                                        # ligado e ainda vigente
    status: str
    atualizado_em: Optional[datetime.datetime] = None  # com fuso
    expira_em: Optional[datetime.datetime] = None      # depois disso o app esconde, mesmo sem internet
    expirado: bool = False                             # o admin deixou ligado, mas passou do prazo


class StatusIn(BaseModel):
    ativo: bool
    status: str


class PontuacaoIn(BaseModel):
    aluno_id: Optional[int] = None
    aluno_nome: str = ""
    valor: str
    sexo: Optional[Sexo] = None   # visitante, ou aluno que ainda não escolheu


class AlunoIn(BaseModel):
    nome: str
    invite_code: Optional[str] = None
    codigo: Optional[str] = None  # código de acesso, quando o nome já tem dono
    so_entrar: bool = False       # login automático do app: não recria quem o instrutor removeu


class AdminLoginIn(BaseModel):
    username: str
    password: str


class SenhaIn(BaseModel):
    senha: str


class CredenciaisIn(BaseModel):
    senha_atual: str
    username: str
    password: str


class Token(BaseModel):
    aluno_id: Optional[int] = None
    access_token: str
    token_type: str = "bearer"
    role: str
    nome: Optional[str] = None   # aluno: nome como está no cadastro
    sexo: Optional[str] = None


class ExercicioOut(BaseModel):
    id: int
    nome: str
    model_config = {"from_attributes": True}


class RankingAnualItem(BaseModel):
    aluno_id: Optional[int] = None
    sexo: Optional[str] = None
    nome: str
    apelido: Optional[str] = None
    participacoes: int
    total: float
    melhor: float


class EvolucaoItem(BaseModel):
    data: str
    desafio: str
    valor: str
    menor_melhor: bool = False


class PerfilOut(BaseModel):
    nome: str
    apelido: Optional[str] = None
    foto: Optional[str] = None
    sexo: Optional[str] = None
    model_config = {"from_attributes": True}


class SexoIn(BaseModel):
    sexo: Optional[Sexo] = None


class PerfilIn(BaseModel):
    apelido: Optional[str] = None
    foto: Optional[str] = None


class AvisoIn(BaseModel):
    titulo: str
    corpo: Optional[str] = None
    foto: Optional[str] = None
    categoria: str = "aviso"
    data_evento: Optional[str] = None
    expira_em: datetime.date


class ConfirmacaoOut(BaseModel):
    aluno_id: Optional[int] = None
    aluno_nome: str
    model_config = {"from_attributes": True}


class AvisoOut(BaseModel):
    id: int
    titulo: str
    corpo: Optional[str] = None
    foto: Optional[str] = None
    categoria: str
    data_evento: Optional[str] = None
    expira_em: datetime.date
    criado_em: datetime.datetime
    confirmacoes: List[ConfirmacaoOut]
    model_config = {"from_attributes": True}


class ContatoIn(BaseModel):
    whatsapp: str = Field("", max_length=30)
