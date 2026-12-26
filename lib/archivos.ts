"use client";
import { supabase } from "./supabase/cliente";
import { hoy } from "./fechas";

export type Archivo = { ruta: string; nombre: string; mime: string; datos_ia?: unknown };
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** Las fotos del iPhone pesan mucho: se pasan a JPG de hasta 2.200 px, legible y liviano. */
async function achicar(f: File): Promise<Blob> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.86));
    if (!b) throw new Error();
    return b;
  } catch {
    if (EXT[f.type]) return f;
    throw new Error(`No se pudo leer "${f.name}". Usá una foto JPG o PNG, o un PDF.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function subir(f: File): Promise<Archivo> {
  const pdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  const blob = pdf ? f : await achicar(f);
  const mime = pdf ? "application/pdf" : blob.type;
  if (blob.size > 15 * 1024 * 1024) throw new Error(`"${f.name}" pesa más de 15 MB.`);
  const ruta = `${hoy().slice(0, 7).replace("-", "/")}/${crypto.randomUUID()}.${EXT[mime]}`;
  const { error } = await supabase().storage.from("comprobantes").upload(ruta, blob, { contentType: mime });
  if (error) throw new Error("No se pudo subir el archivo: " + error.message);
  return { ruta, nombre: f.name || "foto.jpg", mime };
}

/** Enlace temporal (10 minutos): los archivos nunca son públicos. */
export async function enlace(ruta: string): Promise<string> {
  const { data, error } = await supabase().storage.from("comprobantes").createSignedUrl(ruta, 600);
  if (error) throw error;
  return data.signedUrl;
}
