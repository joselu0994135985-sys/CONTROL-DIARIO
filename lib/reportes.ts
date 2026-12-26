"use client";
import { rpc, todas } from "./datos";
import { corta, larga, nombreMes, sumarDias } from "./fechas";
import { sumar, type Celda, type Columna, type Reporte, type Seccion } from "./exportar";
import { supabase } from "./supabase/cliente";
import type { Moneda } from "./dinero";
import type { Informe, LineaCredito, Movimiento, Pago } from "./tipos";

export const informe = (desde: string, hasta: string) => rpc<Informe>("informe", { p_desde: desde, p_hasta: hasta });

export type ItemCompra = { id: string; linea: number; producto: string; marca: string | null; modelo: string | null; capacidad: string | null; color: string | null; cantidad: number; precio_unitario: number; total_original: number; total_gs: number };
export type Compra = {
  id: string; fecha: string; moneda: Moneda; cotizacion: number | null; total_original: number; total_gs: number; numero_factura: string | null;
  proveedores: { nombre: string }; detalle_compras: ItemCompra[]; facturas: { id: string }[];
};
export const traerCompras = (desde: string, hasta: string) =>
  todas<Compra>(() => supabase().from("compras")
    .select("id, fecha, moneda, cotizacion, total_original, total_gs, numero_factura, proveedores(nombre), detalle_compras(*), facturas(id)")
    .is("anulado_at", null).gte("fecha", desde).lte("fecha", hasta).order("fecha").order("created_at").order("id").order("linea", { referencedTable: "detalle_compras" }));

export const traerMovimientos = (tipos: string[], desde: string, hasta: string) =>
  todas<Movimiento>(() => supabase().from("v_movimientos").select("*").in("tipo", tipos).eq("anulado", false)
    .gte("fecha", desde).lte("fecha", hasta).order("fecha").order("created_at").order("id"));

export const traerRetiros = (codigo: string, desde: string, hasta: string) =>
  todas<LineaCredito>(() => supabase().from("v_creditos").select("*").eq("proveedor", codigo).gte("fecha", desde).lte("fecha", hasta).order("fecha", { ascending: false }).order("created_at", { ascending: false }).order("linea").order("id"));
export const traerPagos = (codigo: string, desde: string, hasta: string) =>
  todas<Pago>(() => supabase().from("v_pagos").select("*").eq("proveedor", codigo).gte("fecha", desde).lte("fecha", hasta).order("fecha", { ascending: false }).order("created_at", { ascending: false }).order("id"));

const periodo = (d: string, h: string) => (d === h ? larga(d).replace(/^./, (c) => c.toUpperCase()) : d.slice(0, 7) === h.slice(0, 7) && d.endsWith("-01") && sumarDias(h, 1).endsWith("-01") ? nombreMes(d).replace(/^./, (c) => c.toUpperCase()) : `Del ${corta(d)} al ${corta(h)}`);
const sufijo = (d: string, h: string) => (d === h ? d : d.slice(0, 7) === h.slice(0, 7) && d.endsWith("-01") ? d.slice(0, 7) : `${d}_${h}`);

export async function reporteCompras(d: string, h: string): Promise<Reporte> {
  const [cs, inf] = await Promise.all([traerCompras(d, h), informe(d, h)]);
  const columnas: Columna[] = [
    { t: "Fecha", tipo: "fecha" }, { t: "Proveedor", ancho: 20 }, { t: "Producto", ancho: 36 }, { t: "Capacidad", ancho: 12 }, { t: "Color", ancho: 14 },
    { t: "Cant.", tipo: "num", ancho: 8 }, { t: "Precio USD", tipo: "usd" }, { t: "Precio Gs.", tipo: "gs" }, { t: "Cotización", tipo: "num", ancho: 12 }, { t: "Total Gs.", tipo: "gs" },
  ];
  const filas: Celda[][] = [], fuertes: number[] = [];
  const porDia = new Map<string, Compra[]>();
  cs.forEach((c) => porDia.set(c.fecha, [...(porDia.get(c.fecha) ?? []), c]));
  for (const [f, lista] of porDia) {
    for (const c of lista) for (const i of c.detalle_compras) {
      filas.push([f, c.proveedores.nombre, i.producto, i.capacidad, i.color, i.cantidad, c.moneda === "USD" ? i.precio_unitario : null, c.moneda === "PYG" ? i.precio_unitario : null, c.cotizacion, i.total_gs]);
    }
    if (porDia.size > 1) {
      fuertes.push(filas.length);
      filas.push([`Subtotal ${corta(f)}`, null, null, null, null, sumar(lista.flatMap((c) => c.detalle_compras.map((i) => i.cantidad))), null, null, null, sumar(lista.map((c) => c.total_gs))]);
    }
  }
  return {
    titulo: d === h ? "Compras del día" : "Compras del mes", periodo: periodo(d, h), archivo: `Compras_${sufijo(d, h)}`,
    secciones: [
      { titulo: "Detalle", columnas, filas, fuertes, total: ["Total", null, null, null, null, inf.compras.unidades, null, null, null, inf.compras.total_gs] },
      secProveedores(inf),
      ...(d === h ? [] : [{
        titulo: "Por fecha", columnas: [{ t: "Fecha", tipo: "fecha" }, { t: "Productos", tipo: "num" }, { t: "Unidades", tipo: "num" }, { t: "Comprado en USD", tipo: "usd" }, { t: "Comprado en Gs.", tipo: "gs" }, { t: "Total Gs.", tipo: "gs" }] as Columna[],
        filas: inf.compras.por_fecha.map((x) => [x.fecha, x.productos, x.unidades, x.total_usd, x.total_pyg, x.total_gs]),
        total: ["Total", inf.compras.productos, inf.compras.unidades, inf.compras.total_usd, inf.compras.total_pyg, inf.compras.total_gs],
      }, {
        titulo: "Más comprados", columnas: [{ t: "Producto", ancho: 40 }, { t: "Unidades", tipo: "num" }, { t: "Total Gs.", tipo: "gs" }] as Columna[],
        filas: inf.compras.mas_comprados.map((x) => [x.nombre, x.unidades, x.total_gs]),
      }]),
    ],
  };
}
const secProveedores = (inf: Informe): Seccion => ({
  titulo: "Compras por proveedor", columnas: [{ t: "Proveedor" }, { t: "Productos", tipo: "num" }, { t: "Unidades", tipo: "num" }, { t: "Total Gs.", tipo: "gs" }],
  filas: inf.compras.por_proveedor.map((x) => [x.nombre, x.productos, x.unidades, x.total_gs]),
  total: ["Total", inf.compras.productos, inf.compras.unidades, inf.compras.total_gs],
});

export async function reporteCarli(d: string, h: string): Promise<Reporte> {
  const [movs, antes, inf] = await Promise.all([traerMovimientos(["carli_utilizado", "carli_transferencia", "carli_recibido"], d, h), informe(sumarDias(d, -1), sumarDias(d, -1)), informe(d, h)]);
  let saldo = antes.carli.saldo;
  const filas: Celda[][] = [["Saldo anterior", null, null, null, null, saldo]];
  for (const m of movs) {
    if (m.tipo === "carli_recibido") continue;
    const u = m.tipo === "carli_utilizado";
    saldo = sumar([saldo, u ? m.total_gs : -m.total_gs]);
    filas.push([m.fecha, m.titulo, m.cotizacion, u ? m.total_gs : null, u ? null : m.total_gs, saldo]);
  }
  const recibidos = movs.filter((m) => m.tipo === "carli_recibido");
  return {
    titulo: "Cuenta corriente de Carli", periodo: periodo(d, h), archivo: `Carli_${sufijo(d, h)}`,
    secciones: [
      { titulo: "Estado de cuenta", fuertes: [0], columnas: [{ t: "Fecha", tipo: "fecha", ancho: 16 }, { t: "Movimiento" }, { t: "Cotización", tipo: "num", ancho: 12 }, { t: "Utilizado", tipo: "gs" }, { t: "Devuelto", tipo: "gs" }, { t: "Saldo", tipo: "gs" }], filas, total: ["Total", inf.carli.estado, null, inf.carli.utilizado, inf.carli.devuelto, inf.carli.saldo] },
      ...(recibidos.length ? [{ titulo: "Dinero recibido (informativo)", columnas: [{ t: "Fecha", tipo: "fecha" }, { t: "Importe", tipo: "gs" }] as Columna[], filas: recibidos.map((m) => [m.fecha, m.total_gs]), total: ["Total", inf.carli.recibido] }] : []),
    ],
  };
}

export async function reporteCredito(cod: "HH" | "MZ", d: string, h: string): Promise<Reporte> {
  const [rs, ps, inf] = await Promise.all([traerRetiros(cod, d, h), traerPagos(cod, d, h), informe(d, h)]);
  const c = inf.creditos[cod];
  return {
    titulo: `Cuenta corriente ${cod}`, periodo: periodo(d, h), archivo: `${cod}_${sufijo(d, h)}`,
    secciones: [
      { titulo: "Resumen", columnas: [{ t: "Concepto" }, { t: "Importe", tipo: "gs" }], filas: [["Retirado en el período", c.retirado], ["Pagado en el período", c.pagado], ["Saldo pendiente al cierre", c.saldo]], fuertes: [2] },
      { titulo: "Retiros", columnas: [{ t: "Fecha", tipo: "fecha" }, { t: "Dispositivo", ancho: 38 }, { t: "Cant.", tipo: "num", ancho: 8 }, { t: "Total", tipo: "gs" }, { t: "Pagado a hoy", tipo: "gs" }, { t: "Saldo a hoy", tipo: "gs" }, { t: "Estado", ancho: 24 }], filas: [...rs].reverse().map((r) => [r.fecha, r.dispositivo, r.cantidad, r.total_gs, r.pagado_gs, r.saldo_gs, r.estado]), total: ["Total", null, sumar(rs.map((r) => r.cantidad)), sumar(rs.map((r) => r.total_gs)), sumar(rs.map((r) => r.pagado_gs)), sumar(rs.map((r) => r.saldo_gs)), null] },
      { titulo: "Pagos", columnas: [{ t: "Fecha", tipo: "fecha" }, { t: "Dispositivo", ancho: 38 }, { t: "Retirado el", tipo: "fecha" }, { t: "Banco", ancho: 16 }, { t: "Pago USD", tipo: "usd" }, { t: "Desembolsado", tipo: "gs" }, { t: "Descontado", tipo: "gs" }], filas: [...ps].reverse().map((p) => [p.fecha, p.dispositivo, p.fecha_retiro, p.banco, p.moneda === "USD" ? p.importe : null, p.total_gs, p.aplicado_gs]), total: ["Total", null, null, null, null, c.desembolsado, c.pagado] },
    ],
  };
}

export async function reporteGastos(d: string, h: string): Promise<Reporte> {
  const [ms, inf] = await Promise.all([traerMovimientos(["gasto"], d, h), informe(d, h)]);
  return {
    titulo: "Gastos del local", periodo: periodo(d, h), archivo: `Gastos_${sufijo(d, h)}`,
    secciones: [
      { titulo: "Detalle", columnas: [{ t: "Fecha", tipo: "fecha" }, { t: "Categoría", ancho: 22 }, { t: "Descripción", ancho: 32 }, { t: "Importe USD", tipo: "usd" }, { t: "Cotización", tipo: "num", ancho: 12 }, { t: "Total Gs.", tipo: "gs" }], filas: ms.map((m) => [m.fecha, m.categoria, m.titulo === m.categoria ? null : m.titulo, m.moneda === "USD" ? m.importe : null, m.moneda === "USD" ? m.cotizacion : null, m.total_gs]), total: ["Total", null, null, null, null, inf.gastos.total_gs] },
      secCategorias(inf),
    ],
  };
}
const secCategorias = (inf: Informe): Seccion => ({
  titulo: "Gastos por categoría", columnas: [{ t: "Categoría" }, { t: "Cantidad", tipo: "num" }, { t: "Total Gs.", tipo: "gs" }],
  filas: inf.gastos.por_categoria.map((x) => [x.nombre, x.cantidad, x.total_gs]), total: ["Total", sumar(inf.gastos.por_categoria.map((x) => x.cantidad)), inf.gastos.total_gs],
});

/** Los renglones del resumen: los usan el balance, el cierre y los informes. */
export function renglones(i: Informe): [string, number][] {
  return [
    ["Compras de mercadería", i.compras.total_gs], ["Dinero utilizado de Carli", i.carli.utilizado], ["Dinero devuelto a Carli", i.carli.devuelto], ["Saldo con Carli", i.carli.saldo],
    ["Retiros a crédito HH", i.creditos.HH.retirado], ["Pagos a HH", i.creditos.HH.pagado], ["Saldo HH", i.creditos.HH.saldo],
    ["Retiros a crédito MZ", i.creditos.MZ.retirado], ["Pagos a MZ", i.creditos.MZ.pagado], ["Saldo MZ", i.creditos.MZ.saldo],
    ["Gastos del local", i.gastos.total_gs], ["Total de compromisos pendientes", i.compromisos],
  ];
}

export function reporteBalance(i: Informe, titulo = "Balance general"): Reporte {
  const cc: Columna[] = [{ t: "Concepto", ancho: 44 }, { t: "Importe", tipo: "gs" }];
  return {
    titulo, periodo: periodo(i.desde, i.hasta), archivo: `${titulo.replace(/ /g, "_")}_${sufijo(i.desde, i.hasta)}`,
    secciones: [
      { titulo: "Resumen financiero", columnas: cc, filas: renglones(i), fuertes: [3, 6, 9, 11] },
      { titulo: "Mercadería sin duplicar", columnas: cc, filas: [["Compras registradas", i.compras.total_gs], ["Retiros a crédito no cargados en Compras", sumar([i.creditos.HH.retirado_fuera_compras, i.creditos.MZ.retirado_fuera_compras])]], total: ["Total de mercadería ingresada", i.mercaderia_total] },
      secProveedores(i),
      { titulo: "Cuentas HH y MZ", columnas: [{ t: "Cuenta" }, { t: "Retirado", tipo: "gs" }, { t: "Pagado", tipo: "gs" }, { t: "Saldo", tipo: "gs" }], filas: (["HH", "MZ"] as const).map((k) => [k, i.creditos[k].retirado, i.creditos[k].pagado, i.creditos[k].saldo]), total: ["Combinado", sumar([i.creditos.HH.retirado, i.creditos.MZ.retirado]), sumar([i.creditos.HH.pagado, i.creditos.MZ.pagado]), sumar([i.creditos.HH.saldo, i.creditos.MZ.saldo])] },
      secCategorias(i),
    ],
  };
}
