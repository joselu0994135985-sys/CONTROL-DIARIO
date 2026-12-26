"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { VerArchivo } from "@/components/Archivos";
import { Cambio } from "@/components/formulario";
import { Movimientos } from "@/components/Movimientos";
import { Boton, Campo, Carga, Opciones, Panel, Titulo, Vacio } from "@/components/ui";
import { useForm } from "@/components/useForm";
import { useDatos } from "@/lib/datos";
import { corta, finMes, hoy, MESES_LISTA } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";
import { NOMBRE_TIPO, rutaMov, type ArchivoGuardado, type Movimiento } from "@/lib/tipos";

type Ver = "movimientos" | "archivos" | "cambios";
const VACIO = { texto: "", tipo: "", anio: "", mes: "", fecha: "", contraparte: "", categoria: "", estado: "", anulados: "" };
const TABLAS: Record<string, string> = {
  compras: "Compra", detalle_compras: "Producto de compra", facturas: "Factura", movimientos_carli: "Dinero de Carli", transferencias_carli: "Transferencia a Carli", retiros_credito: "Retiro a crédito",
  detalle_retiros_credito: "Dispositivo retirado", pagos_credito: "Pago de crédito", comprobantes_credito: "Comprobante de crédito", comprobantes: "Comprobante", gastos_local: "Gasto", cotizaciones: "Cotización",
  proveedores: "Proveedor", bancos: "Banco", cuentas_bancarias: "Cuenta bancaria", categorias_gastos: "Categoría", usuarios: "Usuario", configuraciones: "Configuración", cierres_diarios: "Cierre diario", cierres_mensuales: "Cierre mensual",
};
export default function Historial() {
  const q = useSearchParams();
  const [ver, setVer] = useState<Ver>((q.get("ver") as Ver) ?? "movimientos");
  const { f, setF, texto } = useForm({ ...VACIO, tipo: q.get("tipo") ?? "" });
  const [filtros, setFiltros] = useState(!!q.get("tipo"));
  const [cuantos, setCuantos] = useState(50);
  const [buscar, setBuscar] = useState("");
  useEffect(() => { const t = setTimeout(() => setBuscar(f.texto), 300); return () => clearTimeout(t); }, [f.texto]);
  const { texto: _t, ...resto } = f; void _t;
  const clave = JSON.stringify({ ...resto, buscar, ver });
  useEffect(() => setCuantos(50), [clave]);

  const listas = useDatos(async () => {
    const [p, c, primero] = await Promise.all([supabase().from("proveedores").select("nombre").order("nombre"), supabase().from("categorias_gastos").select("nombre").order("orden"), supabase().from("v_movimientos").select("fecha").order("fecha").limit(1).maybeSingle()]);
    const y0 = Number(primero.data?.fecha?.slice(0, 4) ?? hoy().slice(0, 4)), y1 = Number(hoy().slice(0, 4));
    return { proveedores: ["HH", "MZ", "Carli", ...(p.data ?? []).map((x) => x.nombre as string)], categorias: (c.data ?? []).map((x) => x.nombre as string), anios: Array.from({ length: y1 - y0 + 1 }, (_, i) => String(y1 - i)) };
  }, []);

  function rango(): [string, string] | null {
    if (f.fecha) return [f.fecha, f.fecha];
    const a = f.anio || (f.mes ? hoy().slice(0, 4) : "");
    if (!a) return null;
    return f.mes ? [`${a}-${f.mes}-01`, finMes(`${a}-${f.mes}-01`)] : [`${a}-01-01`, `${a}-12-31`];
  }
  const { datos: d, error, cargando, recargar } = useDatos(async () => {
    const r = rango();
    if (ver === "cambios") {
      let c = supabase().from("historial_modificaciones").select("*").order("id", { ascending: false }).range(0, cuantos);
      if (r) c = c.gte("created_at", r[0] + "T00:00:00-03:00").lte("created_at", r[1] + "T23:59:59-03:00");
      const { data, error } = await c;
      if (error) throw error;
      return { ver, filas: data };
    }
    if (ver === "archivos") {
      let c = supabase().from("v_archivos").select("*").order("fecha", { ascending: false }).order("created_at", { ascending: false }).range(0, cuantos);
      if (r) c = c.gte("fecha", r[0]).lte("fecha", r[1]);
      if (f.tipo) c = c.eq("tipo", f.tipo === "carli_utilizado" || f.tipo === "carli_recibido" ? "carli_dinero" : f.tipo);
      if (f.contraparte) c = c.eq("contraparte", f.contraparte);
      if (f.categoria) c = c.eq("contraparte", f.categoria);
      const { data, error } = await c;
      if (error) throw error;
      return { ver, filas: data };
    }
    let c = supabase().from("v_movimientos").select("*").order("fecha", { ascending: false }).order("created_at", { ascending: false }).order("id").range(0, cuantos);
    if (r) c = c.gte("fecha", r[0]).lte("fecha", r[1]);
    if (f.tipo) c = c.eq("tipo", f.tipo);
    if (f.contraparte) c = c.eq("contraparte", f.contraparte);
    if (f.categoria) c = c.eq("categoria", f.categoria);
    if (f.estado) c = c.eq("tipo", "retiro").eq("estado", f.estado);
    if (!f.anulados) c = c.eq("anulado", false);
    for (const w of buscar.toLowerCase().split(/\s+/).filter(Boolean)) c = c.like("busqueda", `%${w.replace(/[\\%_]/g, "\\$&")}%`);
    const { data, error } = await c;
    if (error) throw error;
    return { ver, filas: data };
  }, [clave, cuantos]);
  const filas = d?.ver === ver ? d.filas : null;
  const activos = Object.entries(f).filter(([k, v]) => k !== "texto" && v).length;
  return (
    <div className="mx-auto max-w-3xl">
      <Titulo>Historial</Titulo>
      <div className="space-y-3">
        <Opciones nombre="Ver" valor={ver} opciones={[["movimientos", "Movimientos"], ["archivos", "Comprobantes"], ["cambios", "Cambios"]]} onCambio={setVer} />
        {ver === "movimientos" && <input type="search" aria-label="Buscar producto o movimiento" placeholder="Buscar producto, proveedor, referencia…" className="campo" {...texto("texto")} />}
        <Boton tono="borde" className="w-full" onClick={() => setFiltros(!filtros)} aria-expanded={filtros}>{filtros ? "Ocultar filtros" : "Filtros"}{activos ? ` (${activos})` : ""}</Boton>
        {filtros && (
          <div className="grid grid-cols-2 gap-4 rounded-xl bg-papel p-4">
            <Campo nombre="Año"><select className="campo" {...texto("anio")}><option value="">Todos</option>{listas.datos?.anios.map((a) => <option key={a}>{a}</option>)}</select></Campo>
            <Campo nombre="Mes"><select className="campo" {...texto("mes")}><option value="">Todos</option>{MESES_LISTA.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}</select></Campo>
            <Campo nombre="Fecha exacta" className={ver === "cambios" ? "col-span-2" : ""}><input type="date" className="campo" {...texto("fecha")} /></Campo>
            {ver !== "cambios" && <>
              <Campo nombre="Tipo"><select className="campo" {...texto("tipo")}><option value="">Todos</option>{Object.entries(NOMBRE_TIPO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
              <Campo nombre="Proveedor"><select className="campo" {...texto("contraparte")}><option value="">Todos</option>{listas.datos?.proveedores.map((x) => <option key={x}>{x}</option>)}</select></Campo>
              <Campo nombre="Categoría de gasto"><select className="campo" {...texto("categoria")}><option value="">Todas</option>{listas.datos?.categorias.map((x) => <option key={x}>{x}</option>)}</select></Campo>
            </>}
            {ver === "movimientos" && <>
              <Campo nombre="Estado de pago"><select className="campo" {...texto("estado")}><option value="">Todos</option><option>PENDIENTE</option><option>PAGADO PARCIALMENTE</option><option>PAGADO</option></select></Campo>
              <Campo nombre="Anulados"><select className="campo" {...texto("anulados")}><option value="">Ocultar</option><option value="si">Mostrar</option></select></Campo>
            </>}
            <Boton tono="borde" className="col-span-2" onClick={() => setF({ ...VACIO, texto: f.texto })}>Quitar filtros</Boton>
          </div>
        )}
      </div>
      <Panel className="mt-4">
        {!filas ? <div className="p-4"><Carga error={error} reintentar={recargar} /></div> : ver === "movimientos" ? <Movimientos lista={filas.slice(0, cuantos) as Movimiento[]} vacio="Ningún movimiento coincide con la búsqueda." /> : !filas.length ? <Vacio>No hay nada en este período.</Vacio> : ver === "cambios" ? (
          <ul className="divide-y divide-linea">{filas.slice(0, cuantos).map((c) => <Cambio key={c.id} c={c} titulo={TABLAS[c.tabla] ?? c.tabla} />)}</ul>
        ) : (
          <ul className="divide-y divide-linea">{(filas.slice(0, cuantos) as ArchivoGuardado[]).map((a) => (
            <li key={a.id} className="flex items-center gap-2 pr-4"><VerArchivo {...a} pie={`${a.contraparte}, ${corta(a.fecha)}`} /><Link href={rutaMov(a.tipo, a.abrir_id)} className="shrink-0 py-3 font-semibold text-compra">Abrir registro</Link></li>
          ))}</ul>
        )}
      </Panel>
      {filas && filas.length > cuantos && <Boton tono="borde" className="mt-4 w-full" disabled={cargando} onClick={() => setCuantos((n) => n + 50)}>{cargando ? "Cargando…" : "Ver más"}</Boton>}
    </div>
  );
}
