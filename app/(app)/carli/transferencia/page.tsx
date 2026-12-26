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
import { aGs, dec, gs, type Moneda } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";
import { informe } from "@/lib/reportes";
import { supabase } from "@/lib/supabase/cliente";

const VACIO = { fecha: "", importe: "", moneda: "PYG" as Moneda, cotizacion: "", banco_origen_id: "", banco_destino_id: "", cuenta_destino_id: "", cuenta_destino: "", titular: "", referencia: "", observaciones: "", anulado_at: "" };

export default function Pagina() {
  const id = useSearchParams().get("id");
  return <Formulario key={id ?? "nuevo"} id={id} />;
}
function Formulario({ id }: { id: string | null }) {
  const router = useRouter(), cot = useCotizacion();
  const { f, setF, poner, texto } = useForm({ ...VACIO, fecha: hoy() });
  const [archivos, setArchivos] = useState<Archivo[]>([]), [ocupado, setOcupado] = useState(false);
  const g = useGuardar("guardar_transferencia_carli", id);
  const carga = useDatos(async () => {
    const [b, c, i, t] = await Promise.all([
      supabase().from("bancos").select("id, nombre").eq("activo", true).order("nombre"),
      supabase().from("cuentas_bancarias").select("id, banco_id, numero, titular").eq("activo", true).order("titular"),
      informe(hoy(), hoy()),
      id ? supabase().from("transferencias_carli").select(Object.keys(VACIO).join(", ")).eq("id", id).single() : null,
    ]);
    if (b.error) throw b.error;
    if (c.error) throw c.error;
    if (t?.error) throw t.error;
    if (t?.data) setF(limpio(t.data as unknown as Record<string, unknown>) as typeof VACIO);
    return { bancos: b.data, cuentas: c.data, saldo: i.carli.saldo };
  }, [id], false);
  useEffect(() => { if (!id && cot) setF((x) => ({ ...x, cotizacion: x.cotizacion || cot.valor })); }, [cot, id, setF]);
  if (!carga.datos) return <Carga error={carga.error} reintentar={carga.recargar} />;

  const { bancos, cuentas, saldo } = carga.datos;
  const total = aGs(f.importe, f.moneda, f.cotizacion);
  const anulado = !!f.anulado_at;
  const misCuentas = cuentas.filter((c) => c.banco_id === f.banco_destino_id);
  const queda = total ? dec(saldo).minus(total) : null;
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>{id ? "Transferencia a Carli" : "Registrar transferencia a Carli"}</Titulo>
      {anulado && <div className="mb-4"><Aviso>Esta transferencia está anulada: no descuenta del saldo.</Aviso></div>}
      <form onSubmit={(e) => { e.preventDefault(); const { anulado_at: _, ...p } = f; void _; g.guardar({ ...p, archivos }, () => { avisar(id ? "Cambios guardados" : "Transferencia registrada"); router.replace(`/carli?fecha=${f.fecha}`); }); }}>
        <fieldset disabled={anulado} className="space-y-5">
          <Campo nombre="Fecha"><CampoFecha valor={f.fecha} onCambio={poner("fecha")} /></Campo>
          <Opciones nombre="Moneda" valor={f.moneda} opciones={[["PYG", "Guaraníes"], ["USD", "Dólares"]]} onCambio={poner("moneda")} />
          <Campo nombre="Importe transferido"><CampoDinero valor={f.importe} onCambio={poner("importe")} moneda={f.moneda} /></Campo>
          {!id && saldo > 0 && f.moneda === "PYG" && <button type="button" className="-mt-2 block font-semibold text-pago" onClick={() => poner("importe")(String(saldo))}>Usar el saldo completo: {gs(saldo)}</button>}
          {f.moneda === "USD" && <CampoCotizacion valor={f.cotizacion} onCambio={poner("cotizacion")} sugerida={cot} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo nombre="Banco de origen"><select className="campo" {...texto("banco_origen_id")}><option value="">Sin indicar</option>{bancos.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></Campo>
            <Campo nombre="Banco de destino"><select className="campo" value={f.banco_destino_id} onChange={(e) => setF((x) => ({ ...x, banco_destino_id: e.target.value, cuenta_destino_id: "" }))}><option value="">Sin indicar</option>{bancos.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></Campo>
          </div>
          {misCuentas.length > 0 && (
            <Campo nombre="Cuenta guardada"><select className="campo" value={f.cuenta_destino_id} onChange={(e) => { const c = cuentas.find((x) => x.id === e.target.value); setF((x) => ({ ...x, cuenta_destino_id: e.target.value, ...(c ? { cuenta_destino: c.numero, titular: c.titular } : {}) })); }}><option value="">Escribir otra</option>{misCuentas.map((c) => <option key={c.id} value={c.id}>{c.titular}, {c.numero}</option>)}</select></Campo>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo nombre="Cuenta de destino"><input className="campo" inputMode="numeric" autoComplete="off" {...texto("cuenta_destino")} /></Campo>
            <Campo nombre="Titular"><input className="campo" autoComplete="off" {...texto("titular")} /></Campo>
          </div>
          <p className="text-sm text-tenue">Para agregar bancos o cuentas, entrá a <Link href="/ajustes" className="font-semibold text-compra">Ajustes</Link>.</p>
          <Campo nombre="Número de referencia (opcional)"><input className="campo" autoComplete="off" {...texto("referencia")} /></Campo>
          <div><span className="mb-1.5 block text-sm font-semibold">Comprobante</span><Adjuntar archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} /></div>
          <Campo nombre="Observaciones (opcional)"><textarea className="campo" {...texto("observaciones")} /></Campo>
          <Panel className="divide-y divide-linea">
            <Dato nombre="Se descuenta del saldo" valor={total ? gs(total) : "Falta la cotización"} fuerte tono="text-pago" />
            {!id && queda && total?.gt(0) && <Dato nombre={queda.lt(0) ? "Queda a favor" : "Queda pendiente"} valor={gs(queda.abs())} />}
          </Panel>
          {!anulado && <BarraGuardar error={g.error} guardando={g.guardando} ocupado={ocupado} tono="pago" texto={id ? "Guardar cambios" : "Registrar transferencia"} />}
        </fieldset>
      </form>
      {g.dialogo}
      {id && <PieRegistro tipo="carli_transferencia" tabla="transferencias_carli" id={id} anulado={anulado} volver="/carli" />}
    </div>
  );
}
