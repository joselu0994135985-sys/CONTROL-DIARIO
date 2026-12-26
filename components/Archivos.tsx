"use client";
import { Camera, FileText, ImageIcon, Images, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { enlace, subir, type Archivo } from "@/lib/archivos";
import { mensaje } from "@/lib/datos";
import type { ArchivoGuardado } from "@/lib/tipos";
import { Aviso, Dialogo } from "./ui";

/** Foto con cámara, galería o PDF. Se suben apenas se eligen, al depósito privado. */
export function Adjuntar({ archivos, onCambio, onOcupado, alSubir, grande }: {
  archivos: Archivo[]; onCambio: (a: Archivo[]) => void; onOcupado?: (o: boolean) => void; alSubir?: (a: Archivo[]) => void; grande?: boolean;
}) {
  const camara = useRef<HTMLInputElement>(null), galeria = useRef<HTMLInputElement>(null), pdf = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(0);
  const [error, setError] = useState("");

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const lista = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!lista.length) return;
    setError(""); setSubiendo(lista.length); onOcupado?.(true);
    const res = await Promise.allSettled(lista.map(subir));
    const ok = res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const mal = res.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (mal) setError(mensaje(mal.reason));
    const todos = [...archivos, ...ok];
    if (ok.length) onCambio(todos);
    setSubiendo(0); onOcupado?.(false);
    if (ok.length) alSubir?.(todos);
  }
  const b = grande
    ? "flex min-h-24 flex-col items-center justify-center gap-2 rounded-lg px-2 text-center font-semibold"
    : "flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[#b9c3cf] bg-papel px-2 text-sm font-semibold";
  return (
    <div className="space-y-3">
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} data-testid="camara" />
      <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={elegir} data-testid="galeria" />
      <input ref={pdf} type="file" accept="application/pdf" multiple hidden onChange={elegir} data-testid="pdf" />
      <div className="grid grid-cols-3 gap-2">
        <button type="button" disabled={!!subiendo} onClick={() => camara.current?.click()} className={`${b} ${grande ? "bg-compra text-white" : ""}`}><Camera size={grande ? 28 : 18} aria-hidden />Sacar foto</button>
        <button type="button" disabled={!!subiendo} onClick={() => galeria.current?.click()} className={`${b} ${grande ? "bg-compra-s text-compra" : ""}`}><Images size={grande ? 28 : 18} aria-hidden />Galería</button>
        <button type="button" disabled={!!subiendo} onClick={() => pdf.current?.click()} className={`${b} ${grande ? "bg-compra-s text-compra" : ""}`}><FileText size={grande ? 28 : 18} aria-hidden />PDF</button>
      </div>
      {!!subiendo && <p role="status" className="text-tenue">Subiendo {subiendo === 1 ? "el archivo" : `${subiendo} archivos`}…</p>}
      {error && <Aviso tono="deuda">{error}</Aviso>}
      {archivos.length > 0 && (
        <ul className="space-y-2">
          {archivos.map((a) => (
            <li key={a.ruta} className="flex items-center gap-1 rounded-lg bg-fondo">
              <VerArchivo ruta={a.ruta} nombre={a.nombre} mime={a.mime} />
              <button type="button" aria-label={`Quitar ${a.nombre}`} className="p-3 text-tenue" onClick={() => onCambio(archivos.filter((x) => x.ruta !== a.ruta))}><X size={18} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VerArchivo({ ruta, nombre, mime, pie }: { ruta: string; nombre: string; mime: string; pie?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (abierto) { setUrl(""); setError(""); enlace(ruta).then(setUrl, (e) => setError(mensaje(e))); }
  }, [abierto, ruta]);
  const esPdf = mime === "application/pdf";
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 text-left">
        {esPdf ? <FileText size={20} className="shrink-0 text-tenue" aria-hidden /> : <ImageIcon size={20} className="shrink-0 text-tenue" aria-hidden />}
        <span className="min-w-0"><span className="block truncate font-medium">{nombre}</span>{pie && <span className="block truncate text-sm text-tenue">{pie}</span>}</span>
      </button>
      <Dialogo abierto={abierto} cerrar={() => setAbierto(false)} titulo={esPdf ? "Documento" : "Foto"}>
        {error ? <Aviso tono="deuda">{error}</Aviso> : !url ? <p className="py-8 text-center text-tenue">Abriendo…</p> : (
          <div className="space-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {!esPdf && <img src={url} alt={nombre} className="w-full rounded-lg" />}
            <a href={url} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-lg bg-tinta font-semibold text-white">{esPdf ? "Abrir PDF" : "Ver en tamaño completo"}</a>
          </div>
        )}
      </Dialogo>
    </>
  );
}

export function ListaArchivos({ archivos }: { archivos: ArchivoGuardado[] }) {
  return <ul className="divide-y divide-linea">{archivos.map((a) => <li key={a.id} className="flex"><VerArchivo {...a} /></li>)}</ul>;
}
