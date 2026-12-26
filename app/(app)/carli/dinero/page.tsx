"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Adjuntar } from "@/components/Archivos";
import { BarraGuardar, CampoCotizacion, PieRegistro, useCotizacion, useGuardar } from "@/components/formulario";
import { avisar, Aviso, Campo, CampoDinero, CampoFecha, Carga, Dato, Opciones, Panel, Titulo } from "@/components/ui";
import { limpio, useForm } from "@/components/useForm";
import type { Archivo } from "@/lib/archivos";
import { useDatos } from "@/lib/datos";
import { aGs, dec, gs } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";

const VACIO = { tipo: "utilizado" as "utilizado" | "recibido", fecha: hoy(), importe_gs: "", importe_usd: "", cotizacion: "", observaciones: "", anulado_at: "" };

export default function Pagina() {
  const id = useSearchParams().get("id");
  return <Formulario key={id ?? "nuevo"} id={id} />;
}
function Formulario({ id }: { id: string | null }) {
  const router = useRouter(), cot = useCotizacion();
  const { f, setF, poner, texto } = useForm({ ...VACIO, fecha: hoy() });
  const [archivos, setArchivos] = useState<Archivo[]>([]), [ocupado, setOcupado] = useState(false);
  const g = useGuardar("guardar_dinero_carli", id);
  const carga = useDatos(async () => {
    if (!id) return true;
    const { data, error } = await supabase().from("movimientos_carli").select("tipo, fecha, importe_gs, importe_usd, cotizacion, observaciones, anulado_at").eq("id", id).single();
    if (error) throw error;
    const l = limpio(data) as typeof VACIO;
    setF({ ...l, importe_gs: l.importe_gs === "0" ? "" : l.importe_gs, importe_usd: l.importe_usd === "0" ? "" : l.importe_usd });
    return true;
  }, [id], false);
  useEffect(() => { if (!id && cot) setF((x) => ({ ...x, cotizacion: x.cotizacion || cot.valor })); }, [cot, id, setF]);
  if (!carga.datos) return <Carga error={carga.error} reintentar={carga.recargar} />;

  const hayUsd = dec(f.importe_usd).gt(0);
  const enGs = aGs(f.importe_usd, "USD", f.cotizacion);
  const total = hayUsd ? enGs?.plus(dec(f.importe_gs)) : dec(f.importe_gs);
  const anulado = !!f.anulado_at;
  const utilizado = f.tipo === "utilizado";
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>{id ? "Dinero de Carli" : "Registrar dinero de Carli"}</Titulo>
      {anulado && <div className="mb-4"><Aviso>Este movimiento está anulado: no suma en el saldo.</Aviso></div>}
      <form onSubmit={(e) => { e.preventDefault(); const { anulado_at: _, ...p } = f; void _; g.guardar({ ...p, archivos }, () => { avisar(id ? "Cambios guardados" : "Movimiento registrado"); router.replace(`/carli?fecha=${f.fecha}`); }); }}>
        <fieldset disabled={anulado} className="space-y-5">
          <div>
            <Opciones nombre="Tipo de movimiento" valor={f.tipo} opciones={[["utilizado", "Utilizado"], ["recibido", "Solo recibido"]]} onCambio={poner("tipo")} />
            <p className="mt-2 text-sm text-tenue">{utilizado ? "Lo utilizado se suma a la deuda con Carli." : "Anotá lo que te entregó y todavía no usaste. No genera deuda; cuando lo uses, registralo como utilizado."}</p>
          </div>
          <Campo nombre="Fecha"><CampoFecha valor={f.fecha} onCambio={poner("fecha")} /></Campo>
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo nombre="Importe en guaraníes"><CampoDinero valor={f.importe_gs} onCambio={poner("importe_gs")} moneda="PYG" /></Campo>
            <Campo nombre="Importe en dólares"><CampoDinero valor={f.importe_usd} onCambio={poner("importe_usd")} moneda="USD" /></Campo>
          </div>
          {hayUsd && <CampoCotizacion valor={f.cotizacion} onCambio={poner("cotizacion")} sugerida={cot} />}
          <Campo nombre="Observaciones (opcional)"><textarea className="campo" {...texto("observaciones")} /></Campo>
          <div><span className="mb-1.5 block text-sm font-semibold">Comprobante (opcional)</span><Adjuntar archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} /></div>
          <Panel className="divide-y divide-linea">
            {hayUsd && <Dato nombre="Dólares en guaraníes" valor={enGs ? gs(enGs) : "Falta la cotización"} />}
            <Dato nombre={utilizado ? "Total a devolver" : "Total recibido"} valor={total ? gs(total) : "Falta la cotización"} fuerte tono={utilizado ? "text-deuda" : ""} />
          </Panel>
          {!anulado && <BarraGuardar error={g.error} guardando={g.guardando} ocupado={ocupado} tono={utilizado ? "deuda" : "tinta"} texto={id ? "Guardar cambios" : utilizado ? "Registrar dinero utilizado" : "Registrar dinero recibido"} />}
        </fieldset>
      </form>
      {g.dialogo}
      {id && <PieRegistro tipo="carli_dinero" tabla="movimientos_carli" id={id} anulado={anulado} volver="/carli" />}
    </div>
  );
}
