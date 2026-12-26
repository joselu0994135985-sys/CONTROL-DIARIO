"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Adjuntar } from "@/components/Archivos";
import { BarraGuardar, CampoCotizacion, PieRegistro, useCotizacion, useGuardar } from "@/components/formulario";
import { avisar, Aviso, Boton, Campo, CampoDinero, CampoFecha, Carga, Dato, Opciones, Panel, Titulo } from "@/components/ui";
import type { Archivo } from "@/lib/archivos";
import { mensaje, useDatos } from "@/lib/datos";
import { aGs, dec, gs, plata, type Moneda } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";

type Item = { k: string; id?: string; producto: string; marca: string; modelo: string; capacidad: string; color: string; cantidad: string; precio: string };
type Leida = {
  proveedor: string | null; fecha: string | null; numero_factura: string | null; moneda: string | null; cotizacion: number | null; total: number | null; dudas: string[];
  items: { producto: string; marca: string | null; modelo: string | null; capacidad: string | null; color: string | null; cantidad: number | null; precio_unitario: number | null; total: number | null }[];
};
const nuevo = (): Item => ({ k: crypto.randomUUID(), producto: "", marca: "", modelo: "", capacidad: "", color: "", cantidad: "1", precio: "" });

export default function Pagina() {
  const q = useSearchParams();
  const id = q.get("id");
  return <Formulario key={id ?? "nueva" + q.get("escanear")} id={id} escanear={q.get("escanear") === "1"} />;
}

function Formulario({ id, escanear }: { id: string | null; escanear: boolean }) {
  const router = useRouter();
  const cot = useCotizacion();
  const [proveedor, setProveedor] = useState(""), [fecha, setFecha] = useState(escanear ? "" : hoy()), [moneda, setMoneda] = useState<Moneda | "">(escanear ? "" : "USD");
  const [cotizacion, setCotizacion] = useState(""), [numero, setNumero] = useState(""), [obs, setObs] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [archivos, setArchivos] = useState<Archivo[]>([]);
  const [ocupado, setOcupado] = useState(false), [leyendo, setLeyendo] = useState(false), [errorIa, setErrorIa] = useState("");
  const [leida, setLeida] = useState<Leida | null>(null);
  const [aMano, setAMano] = useState(false);
  const [anulado, setAnulado] = useState(false);
  const g = useGuardar("guardar_compra", id);

  const provs = useDatos(async () => (await supabase().from("proveedores").select("nombre").eq("activo", true).order("nombre")).data ?? [], []);
  const carga = useDatos(async () => {
    if (!id) return true;
    const { data: c, error } = await supabase().from("compras").select("*, proveedores(nombre), detalle_compras(*)").eq("id", id).order("linea", { referencedTable: "detalle_compras" }).single();
    if (error) throw error;
    setProveedor(c.proveedores.nombre); setFecha(c.fecha); setMoneda(c.moneda); setCotizacion(c.cotizacion ? String(c.cotizacion) : ""); setNumero(c.numero_factura ?? ""); setObs(c.observaciones ?? ""); setAnulado(!!c.anulado_at);
    setItems(c.detalle_compras.map((i: Record<string, string | number | null>) => ({ k: String(i.id), id: String(i.id), producto: i.producto, marca: i.marca ?? "", modelo: i.modelo ?? "", capacidad: i.capacidad ?? "", color: i.color ?? "", cantidad: String(i.cantidad), precio: String(i.precio_unitario) }) as Item));
    return true;
  }, [id], false);
  useEffect(() => { if (!id && !escanear) setItems([nuevo()]); }, [id, escanear]);
  useEffect(() => { if (!id && cot) setCotizacion((v) => v || cot.valor); }, [cot, id]);

  async function leer(lista: Archivo[]) {
    setLeyendo(true); setErrorIa("");
    try {
      const r = await fetch("/api/escanear", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rutas: lista.slice(0, 6).map((a) => a.ruta) }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const l = j as Leida;
      setLeida(l);
      setProveedor(l.proveedor ?? "");
      setFecha(l.fecha && /^\d{4}-\d\d-\d\d$/.test(l.fecha) && l.fecha <= hoy() ? l.fecha : "");
      setMoneda(l.moneda === "USD" || l.moneda === "PYG" ? l.moneda : "");
      setNumero(l.numero_factura ?? "");
      if (l.cotizacion) setCotizacion(String(l.cotizacion));
      setItems(l.items.length ? l.items.map((i) => ({
        k: crypto.randomUUID(), producto: i.producto, marca: i.marca ?? "", modelo: i.modelo ?? "", capacidad: i.capacidad ?? "", color: i.color ?? "",
        cantidad: i.cantidad && Number.isInteger(i.cantidad) ? String(i.cantidad) : "", precio: i.precio_unitario === null ? "" : dec(i.precio_unitario).toDecimalPlaces(2).toString(),
      })) : [{ ...nuevo(), cantidad: "" }]);
    } catch (e) {
      setErrorIa(mensaje(e));
      setItems((x) => (x.length ? x : [{ ...nuevo(), cantidad: "" }]));
    } finally { setLeyendo(false); }
  }

  if (!carga.datos) return <Carga error={carga.error} reintentar={carga.recargar} />;

  const total = items.reduce((a, i) => a.plus(dec(i.precio).times(dec(i.cantidad))), dec(0));
  const totalGs = moneda ? items.reduce<ReturnType<typeof dec> | null>((a, i) => { const x = aGs(dec(i.precio).times(dec(i.cantidad)), moneda, cotizacion); return a && x ? a.plus(x) : null; }, dec(0)) : null;
  const difiere = leida?.total != null && !dec(leida.total).eq(total);
  const cambiar = (k: string, c: Partial<Item>) => setItems((l) => l.map((i) => (i.k === k ? { ...i, ...c } : i)));
  const mostrarForm = !escanear || items.length > 0 || aMano;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!moneda) return g.setError("Elegí la moneda de la compra.");
    if (!items.length) return g.setError("Agregá al menos un producto.");
    if (items.some((i) => i.precio === "")) return g.setError("Falta el precio de algún producto.");
    g.guardar({
      proveedor, fecha, moneda, cotizacion, numero_factura: numero, observaciones: obs, origen: leida ? "escaneo" : "manual",
      items: items.map((i) => ({ id: i.id, producto: i.producto, marca: i.marca, modelo: i.modelo, capacidad: i.capacidad, color: i.color, cantidad: i.cantidad, precio_unitario: i.precio })),
      archivos: archivos.map((a, n) => (n === 0 && leida ? { ...a, datos_ia: leida } : a)),
    }, () => { avisar(id ? "Cambios guardados" : "Compra registrada"); router.replace(`/compras?fecha=${fecha}`); });
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Titulo>{id ? "Compra" : escanear ? "Escanear factura" : "Registrar compra"}</Titulo>
      {anulado && <div className="mb-4"><Aviso>Esta compra está anulada: no suma en los totales y ya no se puede modificar.</Aviso></div>}
      {escanear && (
        <div className="mb-5 space-y-3">
          <Adjuntar grande archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} alSubir={leer} />
          {leyendo && <Aviso tono="compra">Leyendo la factura. Suele tardar unos segundos…</Aviso>}
          {errorIa && <Aviso tono="deuda">{errorIa}</Aviso>}
          {!leyendo && archivos.length > 0 && <Boton tono="borde" onClick={() => leer(archivos)}>Leer de nuevo</Boton>}
          {!mostrarForm && !leyendo && !ocupado && <p className="text-tenue">Sacá la foto con buena luz y la nota completa. Después revisás los datos antes de guardar. <button type="button" className="font-semibold text-compra" onClick={() => { setAMano(true); setItems([nuevo()]); }}>Cargar a mano</button></p>}
        </div>
      )}
      {mostrarForm && !leyendo && (
        <form onSubmit={enviar}>
          <fieldset disabled={anulado} className="space-y-5">
            {leida && <Aviso tono="pago">Revisá los datos antes de guardar. Lo que no se pudo leer quedó marcado en amarillo.</Aviso>}
            {!!leida?.dudas?.length && <Aviso><ul className="list-disc pl-5">{leida.dudas.map((x, i) => <li key={i}>{x}</li>)}</ul></Aviso>}
            <Campo nombre="Proveedor">
              <input className={`campo ${escanear && !proveedor ? "pendiente" : ""}`} list="proveedores" required value={proveedor} onChange={(e) => setProveedor(e.target.value)} autoComplete="off" />
              <datalist id="proveedores">{provs.datos?.map((p) => <option key={p.nombre} value={p.nombre} />)}</datalist>
            </Campo>
            <div className="grid gap-5 sm:grid-cols-2">
              <Campo nombre="Fecha de compra"><CampoFecha valor={fecha} onCambio={setFecha} pendiente /></Campo>
              <div><span className="mb-1.5 block text-sm font-semibold">Moneda</span><Opciones nombre="Moneda" pendiente valor={moneda} opciones={[["USD", "Dólares"], ["PYG", "Guaraníes"]]} onCambio={setMoneda} /></div>
            </div>
            {moneda !== "PYG" && <CampoCotizacion valor={cotizacion} onCambio={setCotizacion} sugerida={cot} />}

            {items.map((i, n) => (
              <Panel key={i.k} titulo={items.length > 1 ? `Producto ${n + 1}` : "Producto"} accion={items.length > 1 ? <button type="button" aria-label={`Quitar producto ${n + 1}`} className="-m-2 p-2 text-deuda" onClick={() => setItems((l) => l.filter((x) => x.k !== i.k))}><Trash2 size={20} /></button> : undefined}>
                <div className="grid grid-cols-2 gap-4 p-4">
                  <Campo nombre="Producto" className="col-span-2"><input className={`campo ${!i.producto && escanear ? "pendiente" : ""}`} required value={i.producto} onChange={(e) => cambiar(i.k, { producto: e.target.value })} placeholder="Descripción" /></Campo>
                  {([["marca", "Marca"], ["modelo", "Modelo"], ["capacidad", "Capacidad"], ["color", "Color"]] as const).map(([k, t]) => (
                    <Campo key={k} nombre={t}><input className={`campo ${leida && !i[k] ? "pendiente" : ""}`} value={i[k]} onChange={(e) => cambiar(i.k, { [k]: e.target.value })} /></Campo>
                  ))}
                  <Campo nombre="Cantidad"><input className={`campo text-right font-semibold ${!i.cantidad ? "pendiente" : ""}`} inputMode="numeric" required value={i.cantidad} onChange={(e) => cambiar(i.k, { cantidad: e.target.value.replace(/\D/g, "").slice(0, 6) })} /></Campo>
                  <Campo nombre="Precio unitario"><CampoDinero valor={i.precio} onCambio={(v) => cambiar(i.k, { precio: v })} moneda={moneda || "USD"} pendiente /></Campo>
                </div>
                <div className="border-t border-linea"><Dato nombre="Total del producto" valor={plata(dec(i.precio).times(dec(i.cantidad)), moneda || "USD")} /></div>
              </Panel>
            ))}
            <Boton tono="borde" className="w-full" onClick={() => setItems((l) => [...l, nuevo()])}><Plus size={20} aria-hidden />Agregar otro producto</Boton>

            <div className="grid gap-5 sm:grid-cols-2">
              <Campo nombre="Número de factura (opcional)"><input className="campo" value={numero} onChange={(e) => setNumero(e.target.value)} /></Campo>
              <Campo nombre="Observaciones (opcional)"><input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
            </div>
            {!escanear && <div><span className="mb-1.5 block text-sm font-semibold">Factura o nota (opcional)</span><Adjuntar archivos={archivos} onCambio={setArchivos} onOcupado={setOcupado} /></div>}

            <Panel className="divide-y divide-linea">
              {moneda === "USD" && <Dato nombre="Total en dólares" valor={plata(total, "USD")} />}
              <Dato nombre="Total" valor={totalGs ? gs(totalGs) : moneda ? "Falta la cotización" : "Falta la moneda"} fuerte tono="text-compra" />
            </Panel>
            {difiere && <Aviso>La factura dice {plata(leida!.total, moneda || "USD")} y los productos suman {plata(total, moneda || "USD")}. Revisá cantidades y precios antes de guardar.</Aviso>}
            {!anulado && <BarraGuardar error={g.error} guardando={g.guardando} ocupado={ocupado} tono="compra" texto={id ? "Guardar cambios" : "Registrar compra"} />}
          </fieldset>
        </form>
      )}
      {g.dialogo}
      {id && <PieRegistro tipo="compra" tabla="compras" id={id} anulado={anulado} volver={`/compras?fecha=${fecha}`} />}
    </div>
  );
}
