"use client";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Adjuntar } from "@/components/Archivos";
import { BarraGuardar, CampoCotizacion, PieRegistro, useCotizacion, useGuardar } from "@/components/formulario";
import { avisar, Aviso, Boton, Campo, CampoDinero, CampoFecha, Carga, Dato, Estado, Opciones, Panel, Titulo } from "@/components/ui";
import type { Archivo } from "@/lib/archivos";
import { useDatos } from "@/lib/datos";
import { aGs, dec, gs, plata, type Moneda } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";
import type { LineaCredito } from "@/lib/tipos";

type Item = { k: string; id?: string; marca: string; modelo: string; capacidad: string; color: string; cantidad: string; precio: string };
const nuevo = (): Item => ({ k: crypto.randomUUID(), marca: "", modelo: "", capacidad: "", color: "", cantidad: "1", precio: "" });

export default function Pagina() {
  const q = useSearchParams(), id = q.get("id");
  return <Formulario key={(id ?? "nuevo") + q.get("proveedor")} id={id} inicial={q.get("proveedor") === "HH" ? "HH" : q.get("proveedor") === "MZ" ? "MZ" : ""} />;
}
function Formulario({ id, inicial }: { id: string | null; inicial: "HH" | "MZ" | "" }) {
  const router = useRouter(), cot = useCotizacion();
  const [prov, setProv] = useState(inicial), [fecha, setFecha] = useState(hoy()), [moneda, setMoneda] = useState<Moneda>("USD"), [cotizacion, setCotizacion] = useState("");
  const [items, setItems] = useState<Item[]>([nuevo()]), [enCompras, setEnCompras] = useState(false), [obs, setObs] = useState(""), [anulado, setAnulado] = useState(false);
  const [archivos, setArchivos] = useState<Archivo[]>([]), [ocupado, setOcupado] = useState(false);
  const g = useGuardar("guardar_retiro", id);
  const carga = useDatos(async () => {
    if (!id) return { lineas: [] as LineaCredito[] };
    const [r, v] = await Promise.all([
      supabase().from("retiros_credito").select("*, proveedores_credito(codigo), detalle_retiros_credito(*)").eq("id", id).order("linea", { referencedTable: "detalle_retiros_credito" }).single(),
      supabase().from("v_creditos").select("*").eq("retiro_id", id).order("linea"),
    ]);
    if (r.error) throw r.error;
    if (v.error) throw v.error;
    const d = r.data;
    setProv(d.proveedores_credito.codigo); setFecha(d.fecha); setMoneda(d.moneda); setCotizacion(d.cotizacion ? String(d.cotizacion) : ""); setEnCompras(d.incluido_en_compras); setObs(d.observaciones ?? ""); setAnulado(!!d.anulado_at);
    setItems(d.detalle_retiros_credito.map((i: Record<string, string | number | null>) => ({ k: String(i.id), id: String(i.id), marca: i.marca ?? "", modelo: i.modelo, capacidad: i.capacidad ?? "", color: i.color ?? "", cantidad: String(i.cantidad), precio: String(i.precio_unitario) }) as Item));
    return { lineas: v.data as LineaCredito[] };
  }, [id], false);
  useEffect(() => { if (!id && cot) setCotizacion((v) => v || cot.valor); }, [cot, id]);
  if (!carga.datos) return <Carga error={carga.error} reintentar={carga.recargar} />;
  const { lineas } = carga.datos;
  const conPagos = lineas.some((l) => l.pagado_gs > 0);
  const cambiar = (k: string, c: Partial<Item>) => setItems((l) => l.map((i) => (i.k === k ? { ...i, ...c } : i)));
  const totalItem = (i: Item) => aGs(dec(i.precio).times(dec(i.cantidad)), moneda, cotizacion);
  const total = items.reduce<ReturnType<typeof dec> | null>((a, i) => { const x = totalItem(i); return a && x ? a.plus(x) : null; }, dec(0));

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!prov) return g.setError("Elegí el proveedor: HH o MZ.");
    g.guardar({ proveedor: prov, fecha, moneda, cotizacion, incluido_en_compras: enCompras, observaciones: obs, archivos, items: items.map((i) => ({ id: i.id, marca: i.marca, modelo: i.modelo, capacidad: i.capacidad, color: i.color, cantidad: i.cantidad, precio_unitario: i.precio })) },
      () => { avisar(id ? "Cambios guardados" : "Retiro registrado"); router.replace(`/creditos/${prov}?fecha=${fecha}`); });
  }
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>{id ? `Retiro a crédito de ${prov}` : "Nuevo retiro a crédito"}</Titulo>
      {anulado && <div className="mb-4"><Aviso>Este retiro está anulado: no suma en la deuda.</Aviso></div>}
      {lineas.length > 0 && (
        <Panel titulo="Estado de pago" className="mb-5"><ul className="divide-y divide-linea">{lineas.map((l) => (
          <li key={l.id} className="space-y-2 px-4 py-3">
            <span className="flex items-start justify-between gap-3"><span className="font-medium">{l.dispositivo}</span><Estado>{l.estado}</Estado></span>
            <span className="flex items-center justify-between gap-3"><span className="text-tenue">Pagado {gs(l.pagado_gs)}. Falta {gs(l.saldo_gs)}</span>{l.saldo_gs > 0 && <Link href={`/creditos/pago?detalle=${l.id}`} className="flex min-h-11 shrink-0 items-center rounded-lg bg-pago px-4 font-semibold text-white">Registrar pago</Link>}</span>
          </li>
        ))}</ul></Panel>
      )}
      {conPagos && <div className="mb-5"><Aviso tono="compra">Este retiro ya tiene pagos: no se pueden cambiar proveedor, fecha, moneda, cotización, ni la cantidad y el precio de los dispositivos pagados.</Aviso></div>}
      <form onSubmit={enviar}>
        <fieldset disabled={anulado} className="space-y-5">
          <fieldset disabled={conPagos} className="space-y-5 disabled:opacity-70">
            <div><span className="mb-1.5 block text-sm font-semibold">Proveedor</span><Opciones nombre="Proveedor" pendiente valor={prov} opciones={[["HH", "HH"], ["MZ", "MZ"]]} onCambio={setProv} /></div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Campo nombre="Fecha de retiro"><CampoFecha valor={fecha} onCambio={setFecha} /></Campo>
              <div><span className="mb-1.5 block text-sm font-semibold">Moneda</span><Opciones nombre="Moneda" valor={moneda} opciones={[["USD", "Dólares"], ["PYG", "Guaraníes"]]} onCambio={setMoneda} /></div>
            </div>
            {moneda === "USD" && <CampoCotizacion valor={cotizacion} onCambio={setCotizacion} sugerida={cot} />}
          </fieldset>
          {items.map((i, n) => {
            const fijo = !!lineas.find((l) => l.id === i.id && l.pagado_gs > 0), t = totalItem(i);
            return (
              <Panel key={i.k} titulo={items.length > 1 ? `Dispositivo ${n + 1}` : "Dispositivo"} accion={items.length > 1 && !fijo ? <button type="button" aria-label={`Quitar dispositivo ${n + 1}`} className="-m-2 p-2 text-deuda" onClick={() => setItems((l) => l.filter((x) => x.k !== i.k))}><Trash2 size={20} /></button> : undefined}>
                <div className="grid grid-cols-2 gap-4 p-4">
                  <Campo nombre="Marca"><input className="campo" value={i.marca} onChange={(e) => cambiar(i.k, { marca: e.target.value })} /></Campo>
                  <Campo nombre="Modelo"><input className="campo" required value={i.modelo} onChange={(e) => cambiar(i.k, { modelo: e.target.value })} /></Campo>
                  <Campo nombre="Capacidad"><input className="campo" placeholder="256GB" value={i.capacidad} onChange={(e) => cambiar(i.k, { capacidad: e.target.value })} /></Campo>
                  <Campo nombre="Color"><input className="campo" value={i.color} onChange={(e) => cambiar(i.k, { color: e.target.value })} /></Campo>
                  <Campo nombre="Cantidad"><input className="campo text-right font-semibold disabled:opacity-60" disabled={fijo} inputMode="numeric" required value={i.cantidad} onChange={(e) => cambiar(i.k, { cantidad: e.target.value.replace(/\D/g, "").slice(0, 5) })} /></Campo>
                  <Campo nombre="Precio unitario"><CampoDinero disabled={fijo} valor={i.precio} onCambio={(v) => cambiar(i.k, { precio: v })} moneda={moneda} /></Campo>
                </div>
                <div className="border-t border-linea"><Dato nombre={plata(dec(i.precio).times(dec(i.cantidad)), moneda)} valor={t ? gs(t) : "Falta la cotización"} /></div>
              </Panel>
            );
          })}
          <Boton tono="borde" className="w-full" onClick={() => setItems((l) => [...l, nuevo()])}><Plus size={20} aria-hidden />Agregar otro dispositivo</Boton>
          <label className="flex gap-3 rounded-lg bg-papel p-4">
            <input type="checkbox" checked={enCompras} onChange={(e) => setEnCompras(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-tinta" />
            <span><span className="font-semibold">También cargué esto en Compras</span><span className="block text-sm text-tenue">Marcalo solo si la misma mercadería está en el módulo de Compras. Así el balance no la suma dos veces.</span></span>
          </label>
          <div><span className="mb-1.5 block text-sm font-semibold">Foto de la nota</span><Adjuntar archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} /></div>
          <Campo nombre="Observaciones (opcional)"><textarea className="campo" value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
          <Panel><Dato nombre="Total a pagar" valor={total ? gs(total) : "Falta la cotización"} fuerte tono="text-deuda" /></Panel>
          {!anulado && <BarraGuardar error={g.error} guardando={g.guardando} ocupado={ocupado} tono="deuda" texto={id ? "Guardar cambios" : "Registrar retiro"} />}
        </fieldset>
      </form>
      {g.dialogo}
      {id && <PieRegistro tipo="retiro" tabla="retiros_credito" id={id} anulado={anulado} volver={`/creditos/${prov}`} />}
    </div>
  );
}
