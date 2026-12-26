"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Adjuntar } from "@/components/Archivos";
import { BarraGuardar, CampoCotizacion, PieRegistro, useCotizacion, useGuardar } from "@/components/formulario";
import { avisar, Aviso, Campo, CampoDinero, CampoFecha, Carga, Dato, Opciones, Panel, Titulo } from "@/components/ui";
import { limpio, useForm } from "@/components/useForm";
import type { Archivo } from "@/lib/archivos";
import { useDatos } from "@/lib/datos";
import { aGs, gs, type Moneda } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";

const VACIO = { fecha: "", categoria_id: "", descripcion: "", importe: "", moneda: "PYG" as Moneda, cotizacion: "", observaciones: "", anulado_at: "" };
export default function Pagina() {
  const id = useSearchParams().get("id");
  return <Formulario key={id ?? "nuevo"} id={id} />;
}
function Formulario({ id }: { id: string | null }) {
  const router = useRouter(), cot = useCotizacion();
  const { f, setF, poner, texto } = useForm({ ...VACIO, fecha: hoy() });
  const [archivos, setArchivos] = useState<Archivo[]>([]), [ocupado, setOcupado] = useState(false);
  const g = useGuardar("guardar_gasto", id);
  const carga = useDatos(async () => {
    const [c, x] = await Promise.all([
      supabase().from("categorias_gastos").select("id, nombre, activo").order("orden").order("nombre"),
      id ? supabase().from("gastos_local").select(Object.keys(VACIO).join(", ")).eq("id", id).single() : null,
    ]);
    if (c.error) throw c.error;
    if (x?.error) throw x.error;
    if (x?.data) setF(limpio(x.data as unknown as Record<string, unknown>) as typeof VACIO);
    return c.data;
  }, [id], false);
  useEffect(() => { if (!id && cot) setF((x) => ({ ...x, cotizacion: x.cotizacion || cot.valor })); }, [cot, id, setF]);
  if (!carga.datos) return <Carga error={carga.error} reintentar={carga.recargar} />;
  const total = aGs(f.importe, f.moneda, f.cotizacion), anulado = !!f.anulado_at;
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>{id ? "Gasto del local" : "Registrar gasto del local"}</Titulo>
      {anulado && <div className="mb-4"><Aviso>Este gasto está anulado: no suma en los totales.</Aviso></div>}
      <form onSubmit={(e) => { e.preventDefault(); const { anulado_at: _, ...p } = f; void _; g.guardar({ ...p, archivos }, () => { avisar(id ? "Cambios guardados" : "Gasto registrado"); router.replace(`/gastos?fecha=${f.fecha}`); }); }}>
        <fieldset disabled={anulado} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo nombre="Fecha"><CampoFecha valor={f.fecha} onCambio={poner("fecha")} /></Campo>
            <Campo nombre="Categoría"><select className="campo" required {...texto("categoria_id")}><option value="">Elegí una</option>{carga.datos.filter((c) => c.activo || c.id === f.categoria_id).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>
          </div>
          <Campo nombre="Descripción (opcional)"><input className="campo" {...texto("descripcion")} /></Campo>
          <Opciones nombre="Moneda" valor={f.moneda} opciones={[["PYG", "Guaraníes"], ["USD", "Dólares"]]} onCambio={(m) => setF((x) => ({ ...x, moneda: m, importe: "" }))} />
          <Campo nombre="Importe"><CampoDinero valor={f.importe} onCambio={poner("importe")} moneda={f.moneda} /></Campo>
          {f.moneda === "USD" && <CampoCotizacion valor={f.cotizacion} onCambio={poner("cotizacion")} sugerida={cot} />}
          <div><span className="mb-1.5 block text-sm font-semibold">Comprobante (opcional)</span><Adjuntar archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} /></div>
          <Campo nombre="Observaciones (opcional)"><textarea className="campo" {...texto("observaciones")} /></Campo>
          <Panel><Dato nombre="Total" valor={total ? gs(total) : "Falta la cotización"} fuerte tono="text-gasto" /></Panel>
          {!anulado && <BarraGuardar error={g.error} guardando={g.guardando} ocupado={ocupado} tono="gasto" texto={id ? "Guardar cambios" : "Registrar gasto"} />}
        </fieldset>
      </form>
      <p className="mt-4 text-sm text-tenue">Para agregar una categoría, entrá a <Link href="/ajustes" className="font-semibold text-compra">Ajustes</Link>.</p>
      {g.dialogo}
      {id && <PieRegistro tipo="gasto" tabla="gastos_local" id={id} anulado={anulado} volver="/gastos" />}
    </div>
  );
}
