"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Adjuntar } from "@/components/Archivos";
import { BarraGuardar, CampoCotizacion, PieRegistro, useCotizacion, useGuardar } from "@/components/formulario";
import { avisar, Aviso, Campo, CampoDinero, CampoFecha, Carga, Dato, Estado, Opciones, Panel, Titulo, Vacio } from "@/components/ui";
import { limpio, useForm } from "@/components/useForm";
import type { Archivo } from "@/lib/archivos";
import { todas, useDatos } from "@/lib/datos";
import { aGs, dec, gs, usd, type Moneda } from "@/lib/dinero";
import { corta, hoy } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";
import type { LineaCredito } from "@/lib/tipos";

export default function Pagina() {
  const q = useSearchParams(), id = q.get("id"), detalle = q.get("detalle");
  if (!id && !detalle) return <Elegir proveedor={q.get("proveedor")} />;
  return <Formulario key={id ?? detalle} id={id} detalle={detalle} />;
}

function Elegir({ proveedor }: { proveedor: string | null }) {
  const { datos, error, recargar } = useDatos(() => todas<LineaCredito>(() => {
    const c = supabase().from("v_creditos").select("*").gt("saldo_gs", 0);
    return (proveedor ? c.eq("proveedor", proveedor) : c).order("fecha").order("created_at").order("linea").order("id");
  }), [proveedor]);
  if (!datos) return <Carga error={error} reintentar={recargar} />;
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>¿Qué dispositivo vas a pagar?</Titulo>
      {(["HH", "MZ"] as const).filter((k) => !proveedor || k === proveedor).map((k) => {
        const l = datos.filter((x) => x.proveedor === k);
        return (
          <Panel key={k} titulo={k} className="mb-5">
            {!l.length ? <Vacio>No le debés nada a {k}.</Vacio> : <ul className="divide-y divide-linea">{l.map((x) => (
              <li key={x.id}><Link href={`/creditos/pago?detalle=${x.id}`} className="flex justify-between gap-4 px-4 py-3 active:bg-fondo"><span><span className="font-medium">{x.cantidad > 1 ? `${x.cantidad} × ` : ""}{x.dispositivo}</span><span className="block text-sm text-tenue">Retirado el {corta(x.fecha)}</span></span><span className="font-semibold whitespace-nowrap text-deuda">{gs(x.saldo_gs)}</span></Link></li>
            ))}</ul>}
          </Panel>
        );
      })}
    </div>
  );
}

const VACIO = { fecha: "", importe: "", moneda: "PYG" as Moneda, cotizacion: "", banco_id: "", observaciones: "", anulado_at: "" };
function Formulario({ id, detalle }: { id: string | null; detalle: string | null }) {
  const router = useRouter(), cot = useCotizacion();
  const { f, setF, poner, texto } = useForm({ ...VACIO, fecha: hoy() });
  const [modo, setModo] = useState<"total" | "parcial">(id ? "parcial" : "total");
  const [archivos, setArchivos] = useState<Archivo[]>([]), [ocupado, setOcupado] = useState(false);
  const g = useGuardar("guardar_pago_credito", id);
  const carga = useDatos(async () => {
    let det = detalle, propio = 0;
    if (id) {
      const { data, error } = await supabase().from("pagos_credito").select("detalle_id, aplicado_gs, fecha, importe, moneda, cotizacion, banco_id, observaciones, anulado_at").eq("id", id).single();
      if (error) throw error;
      const { detalle_id, aplicado_gs, ...resto } = data;
      det = detalle_id; propio = data.anulado_at ? 0 : aplicado_gs;
      setF(limpio(resto) as typeof VACIO);
    }
    const [l, b] = await Promise.all([supabase().from("v_creditos").select("*").eq("id", det).maybeSingle(), supabase().from("bancos").select("id, nombre").eq("activo", true).order("nombre")]);
    if (l.error) throw l.error;
    if (b.error) throw b.error;
    if (!l.data) throw new Error("El retiro de este pago está anulado o no existe.");
    return { l: l.data as LineaCredito, bancos: b.data, saldo: dec(l.data.saldo_gs).plus(propio) };
  }, [id, detalle], false);
  useEffect(() => { if (!id && cot) setF((x) => ({ ...x, cotizacion: x.cotizacion || cot.valor })); }, [cot, id, setF]);
  if (!carga.datos) return <Carga error={carga.error} reintentar={carga.recargar} />;
  const { l, bancos, saldo } = carga.datos;
  const anulado = !!f.anulado_at;
  // Con deuda en USD, un pago en USD se descuenta a la cotización del retiro.
  const base = l.moneda === "USD" ? String(l.cotizacion) : f.cotizacion;
  const importeTotal = f.moneda === "PYG" ? saldo.toString() : dec(base).gt(0) ? saldo.div(dec(base)).toDecimalPlaces(2).toString() : "";
  const importe = modo === "total" ? importeTotal : f.importe;
  let descuenta = f.moneda === "PYG" ? dec(importe) : aGs(importe, "USD", base) ?? dec(0);
  if (f.moneda === "USD" && descuenta.minus(saldo).abs().lte(dec(base).times("0.01").ceil())) descuenta = saldo;
  const queda = saldo.minus(descuenta);
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>{id ? `Pago a ${l.proveedor}` : `Registrar pago a ${l.proveedor}`}</Titulo>
      {anulado && <div className="mb-4"><Aviso>Este pago está anulado: no descuenta de la deuda.</Aviso></div>}
      <Panel className="mb-5 divide-y divide-linea">
        <div className="flex items-start justify-between gap-3 px-4 py-3"><span><span className="font-semibold">{l.cantidad > 1 ? `${l.cantidad} × ` : ""}{l.dispositivo}</span><span className="block text-sm text-tenue">Retirado el {corta(l.fecha)} por {l.moneda === "USD" ? `${usd(l.total_original)} a ${gs(l.cotizacion)}` : gs(l.total_gs)}</span></span><Estado>{l.estado}</Estado></div>
        <Dato nombre="Deuda original" valor={gs(l.total_gs)} />
        <Dato nombre={id ? "Saldo sin contar este pago" : "Saldo pendiente"} valor={gs(saldo)} fuerte tono="text-deuda" />
      </Panel>
      {saldo.lte(0) && !id ? <Aviso tono="pago">Este dispositivo ya está pagado.</Aviso> : (
        <form onSubmit={(e) => { e.preventDefault(); const { anulado_at: _, ...p } = f; void _; g.guardar({ ...p, importe, detalle_id: l.id, archivos }, () => { avisar(id ? "Cambios guardados" : "Pago registrado"); router.replace(`/creditos/${l.proveedor}?ver=pagos&fecha=${f.fecha}`); }); }}>
          <fieldset disabled={anulado} className="space-y-5">
            <Opciones nombre="Tipo de pago" valor={modo} opciones={[["total", "Pago total"], ["parcial", "Pago parcial"]]} onCambio={(m) => { if (m === "parcial" && modo === "total") poner("importe")(""); setModo(m); }} />
            <Campo nombre="Fecha de pago"><CampoFecha valor={f.fecha} min={l.fecha} onCambio={poner("fecha")} /></Campo>
            <Opciones nombre="Moneda" valor={f.moneda} opciones={[["PYG", "Guaraníes"], ["USD", "Dólares"]]} onCambio={(m) => setF((x) => ({ ...x, moneda: m, importe: "" }))} />
            {f.moneda === "USD" && <CampoCotizacion valor={f.cotizacion} onCambio={poner("cotizacion")} sugerida={cot} />}
            <Campo nombre="Importe pagado"><CampoDinero valor={importe} disabled={modo === "total"} onCambio={poner("importe")} moneda={f.moneda} /></Campo>
            <Campo nombre="Banco desde donde pagaste"><select className="campo" {...texto("banco_id")}><option value="">Sin indicar</option>{bancos.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}</select></Campo>
            <div><span className="mb-1.5 block text-sm font-semibold">Comprobante de transferencia</span><Adjuntar archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} /></div>
            <Campo nombre="Observaciones (opcional)"><textarea className="campo" {...texto("observaciones")} /></Campo>
            <Panel className="divide-y divide-linea">
              <Dato nombre="Se descuenta de la deuda" valor={gs(descuenta)} tono="text-pago" />
              <Dato nombre="Saldo después del pago" valor={queda.lt(0) ? "El pago supera la deuda" : gs(queda)} fuerte tono={queda.eq(0) ? "text-pago" : "text-deuda"} />
            </Panel>
            {f.moneda === "USD" && l.moneda === "USD" && f.cotizacion !== "" && !dec(f.cotizacion).eq(dec(l.cotizacion)) && <p className="text-sm text-tenue">La deuda está fijada a {gs(l.cotizacion)} por dólar, la cotización del retiro. Lo que sale de tu caja hoy son {gs(aGs(importe, "USD", f.cotizacion))}, y también queda registrado.</p>}
            {!anulado && <BarraGuardar error={g.error} guardando={g.guardando} ocupado={ocupado} tono="pago" texto={id ? "Guardar cambios" : "Registrar pago"} />}
          </fieldset>
        </form>
      )}
      {g.dialogo}
      {id && <PieRegistro tipo="pago" tabla="pagos_credito" id={id} anulado={anulado} volver={`/creditos/${l.proveedor}`} />}
    </div>
  );
}
