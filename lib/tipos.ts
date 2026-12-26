import type { Moneda } from "./dinero";

export type PorProveedor = { nombre: string; compras: number; productos: number; unidades: number; total_gs: number; total_usd: number };
export type PorFecha = { fecha: string; compras: number; productos: number; unidades: number; total_gs: number; total_usd: number; total_pyg: number };
export type Credito = {
  retirado: number; retirado_fuera_compras: number; pagado: number; desembolsado: number; saldo: number;
  dispositivos_retirados: number; dispositivos_pendientes: number; dispositivos_pagados: number;
};
export type EstadoCarli = "DEUDA PENDIENTE" | "CUENTA SALDADA" | "SALDO A FAVOR";
export type Informe = {
  desde: string; hasta: string;
  compras: {
    total_gs: number; total_usd: number; total_pyg: number; compras: number; productos: number; unidades: number;
    por_proveedor: PorProveedor[]; por_fecha: PorFecha[]; mas_comprados: { nombre: string; unidades: number; total_gs: number }[];
  };
  carli: { recibido: number; utilizado: number; devuelto: number; utilizado_total: number; devuelto_total: number; saldo: number; estado: EstadoCarli };
  creditos: { HH: Credito; MZ: Credito };
  gastos: { total_gs: number; por_categoria: { nombre: string; total_gs: number; cantidad: number }[]; por_fecha: { fecha: string; total_gs: number }[] };
  mercaderia_total: number;
  compromisos: number;
};

export type TipoMov = "compra" | "carli_recibido" | "carli_utilizado" | "carli_transferencia" | "retiro" | "pago" | "gasto";
export type Movimiento = {
  tipo: TipoMov; id: string; abrir_id: string; fecha: string; created_at: string; titulo: string; contraparte: string | null;
  categoria: string | null; moneda: Moneda; importe: number; cotizacion: number | null; total_gs: number; estado: string; anulado: boolean;
};
export type Panel = {
  fecha: string; cotizacion: { valor: number; fecha: string } | null; dia: Informe; mes: Informe; dia_cerrado: boolean; ultimos: Movimiento[];
};
export type LineaCredito = {
  id: string; retiro_id: string; proveedor: "HH" | "MZ"; fecha: string; moneda: Moneda; cotizacion: number | null; dispositivo: string;
  cantidad: number; precio_unitario: number; total_original: number; total_gs: number; pagado_gs: number; saldo_gs: number; estado: string; ultimo_pago: string | null;
};
export type Pago = {
  id: string; detalle_id: string; proveedor: "HH" | "MZ"; fecha: string; fecha_retiro: string; dispositivo: string; importe: number; moneda: Moneda;
  cotizacion: number | null; total_gs: number; aplicado_gs: number; banco: string | null; con_comprobante: boolean;
};
export type ArchivoGuardado = { id: string; ruta: string; nombre: string; mime: string; tipo: string; abrir_id: string; fecha: string; contraparte: string; created_at: string };

export const NOMBRE_TIPO: Record<TipoMov, string> = {
  compra: "Compra", carli_recibido: "Recibido de Carli", carli_utilizado: "Utilizado de Carli", carli_transferencia: "Transferencia a Carli",
  retiro: "Retiro a crédito", pago: "Pago de crédito", gasto: "Gasto del local",
};
/** Color por significado: compras azul, pagos verde, deuda rojo, gastos violeta. */
export const COLOR_TIPO: Record<TipoMov, string> = {
  compra: "compra", carli_recibido: "tenue", carli_utilizado: "deuda", carli_transferencia: "pago", retiro: "deuda", pago: "pago", gasto: "gasto",
};
export function rutaMov(tipo: string, id: string) {
  switch (tipo) {
    case "compra": return `/compras/nueva?id=${id}`;
    case "carli_transferencia": return `/carli/transferencia?id=${id}`;
    case "retiro": return `/creditos/retiro?id=${id}`;
    case "pago": return `/creditos/pago?id=${id}`;
    case "gasto": return `/gastos/nuevo?id=${id}`;
    default: return `/carli/dinero?id=${id}`;
  }
}
