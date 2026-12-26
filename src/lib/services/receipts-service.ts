/**
 * Recibos: upload e URLs assinados (armazenamento privado no Supabase Storage).
 *
 * Só funciona em modo "supabase" (em mock não há storage; o upload é ignorado).
 * Tudo passa pela service-role no servidor; o bucket é privado e os ficheiros
 * só são acessíveis por URL assinado de curta duração.
 */

import { randomUUID } from "node:crypto";
import { dataMode } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const BUCKET = "receipts";

function isUploadable(file: unknown): file is File {
  return (
    typeof file === "object" &&
    file !== null &&
    "arrayBuffer" in file &&
    "size" in file &&
    (file as File).size > 0
  );
}

/** O que um recibo pode ser: a fotografia dele, ou o PDF. */
const TIPOS_DE_RECIBO = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
];

/**
 * O tipo com que o recibo fica guardado, e portanto com que é servido.
 *
 * O `accept` do formulário é uma sugestão ao browser, e o tipo que chega é o
 * que o cliente quis dizer. O que não for fotografia nem PDF guarda-se na mesma
 * (há telemóveis que não dizem o tipo, e um recibo não se perde por isso), mas
 * como ficheiro para descarregar e não como página para abrir.
 */
export function tipoDoRecibo(contentType: string): string {
  return TIPOS_DE_RECIBO.includes(contentType) ? contentType : "application/octet-stream";
}

/** O Storage não aceita este tipo de ficheiro: tentar outra vez não resolve. */
export class TipoDeReciboRecusado extends Error {}

/**
 * Envia o recibo para um caminho **novo**, nunca por cima do anterior.
 *
 * O caminho era sempre o mesmo por despesa, e substituir um recibo escrevia por
 * cima: se a seguir falhasse a gravação, o antigo já não existia. Assim o antigo
 * continua a valer até a despesa apontar para o novo.
 */
export async function uploadReceipt(
  expenseId: string,
  spaceId: string,
  file: unknown,
): Promise<string | null> {
  if (dataMode() !== "supabase" || !isUploadable(file)) return null;
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${spaceId}/${expenseId}-${randomUUID()}.${ext}`;
  const db = getSupabaseAdmin();
  const buffer = Buffer.from(await file.arrayBuffer());
  const { error } = await db.storage.from(BUCKET).upload(path, buffer, {
    contentType: tipoDoRecibo(file.type),
    upsert: false,
  });
  if (error) {
    const recusado =
      (error as { statusCode?: string }).statusCode === "415" || /mime type/i.test(error.message);
    throw recusado ? new TipoDeReciboRecusado(error.message) : new Error(error.message);
  }
  return path;
}

/** Tira do Storage um recibo acabado de enviar que não ficou ligado a nada. */
export async function discardReceipt(path: string): Promise<void> {
  if (dataMode() !== "supabase") return;
  await getSupabaseAdmin().storage.from(BUCKET).remove([path]);
}

export async function signedReceiptUrl(path: string, expiresIn = 120): Promise<string | null> {
  if (dataMode() !== "supabase") return null;
  const db = getSupabaseAdmin();
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, expiresIn);
  if (error) return null;
  return data?.signedUrl ?? null;
}
