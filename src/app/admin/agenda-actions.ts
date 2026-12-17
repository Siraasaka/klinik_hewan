"use server";

import { getSession } from "@/lib/auth/session";
import { listAgenda, type AgendaRow } from "@/lib/db/agenda";
import { addDays } from "@/lib/domain/scheduling";

export async function loadAgendaWeekAction(monday: string): Promise<AgendaRow[]> {
  const session = await getSession();
  if (!session?.staff) throw new Error("Sesi staf tidak ditemukan.");
  return listAgenda(monday, addDays(monday, 6));
}
