"use client";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { mensaje } from "@/lib/datos";
import { aExcel, aPdf, type Reporte } from "@/lib/exportar";
import { Aviso, Boton, Dialogo } from "./ui";

/** Genera el informe y después ofrece guardarlo: en iPhone, compartir solo funciona con un toque directo. */
export function Exportar({ armar, formatos = ["excel", "pdf"] }: { armar: () => Promise<Reporte>; formatos?: ("excel" | "pdf")[] }) {
  const [haciendo, setHaciendo] = useState("");
  const [error, setError] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!archivo) return;
    const u = URL.createObjectURL(archivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [archivo]);
  async function hacer(f: "excel" | "pdf") {
    setHaciendo(f); setError("");
    try { const r = await armar(); setArchivo(await (f === "excel" ? aExcel(r) : aPdf(r))); } catch (e) { setError(mensaje(e)); } finally { setHaciendo(""); }
  }
  const comparte = typeof navigator !== "undefined" && !!archivo && !!navigator.canShare?.({ files: [archivo] });
  return (
    <div>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {formatos.map((f) => <Boton key={f} tono="borde" disabled={!!haciendo} onClick={() => hacer(f)}><Download size={18} aria-hidden />{haciendo === f ? "Generando…" : f === "excel" ? "Excel" : "PDF"}</Boton>)}
      </div>
      {error && <div className="mt-2"><Aviso tono="deuda">{error}</Aviso></div>}
      <Dialogo abierto={!!archivo} cerrar={() => setArchivo(null)} titulo="Informe listo">
        <p className="mb-4 break-all text-tenue">{archivo?.name}</p>
        <div className="space-y-2">
          {comparte && <Boton className="w-full" onClick={() => navigator.share({ files: [archivo!] }).catch(() => {})}>Guardar o compartir</Boton>}
          <a href={url || undefined} download={archivo?.name} className={`flex min-h-12 items-center justify-center rounded-lg font-semibold ${comparte ? "border border-[#b9c3cf]" : "bg-tinta text-white"}`}>Descargar</a>
        </div>
      </Dialogo>
    </div>
  );
}
