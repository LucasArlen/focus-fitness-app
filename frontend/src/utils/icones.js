import { CalendarDays, Flame, Lock, Megaphone, PartyPopper, Siren, User, Users } from "lucide-react";

/** Ícone de cada nível de movimento da academia (mesmo em Início, Treino e Admin). */
export const STATUS_ICONE = {
  fechado:   Lock,
  vazio:     User,
  tranquilo: Users,
  cheio:     Flame,
  lotado:    Siren,
};

/** Ícone de cada categoria de aviso (mesmo em Início e Avisos). */
export const AVISO_ICONE = {
  aviso:   Megaphone,
  evento:  CalendarDays,
  feriado: PartyPopper,
};
