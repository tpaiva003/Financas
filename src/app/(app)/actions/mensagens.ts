"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getRepository } from "@/lib/data";
import { isAdmin } from "@/lib/users";

export async function markMessageReadAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!isAdmin(user.id)) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await getRepository().markContactMessageRead(id);
  // Só a página das mensagens: o global apagava o Router Cache do browser
  // inteiro por causa de um badge que, com as páginas dinâmicas, se atualiza
  // na navegação seguinte de qualquer forma.
  revalidatePath("/mensagens");
}

export async function archiveMessageAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!isAdmin(user.id)) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const archived = String(formData.get("archived") ?? "") === "true";
  await getRepository().setContactMessageArchived(id, archived);
  // Como no marcar-como-lida: o badge não justifica apagar a app inteira da
  // memória do browser.
  revalidatePath("/mensagens");
}

export async function setMessageNotesAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!isAdmin(user.id)) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const raw = String(formData.get("notes") ?? "").trim().slice(0, 2000);
  await getRepository().setContactMessageNotes(id, raw || null);
  revalidatePath("/mensagens");
}
