import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type Moneda = "PYG" | "USD";
export type Num = number | string | Decimal | null | undefined;

/** Convierte a decimal exacto. Vacío o inválido = 0. */
export function dec(v: Num): Decimal {
  if (v === null || v === undefined || v === "") return new Decimal(0);
  try {
    return new Decimal(v);
  } catch {
    return new Decimal(0);
  }
}

function miles(d: Decimal, decimales: number): string {
  const [ent, frac] = d.abs().toFixed(decimales).split(".");
  const e = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (d.isNegative() && !d.isZero() ? "−" : "") + e + (frac ? "," + frac : "");
}

export const num = (v: Num) => miles(dec(v), 0);
export const gs = (v: Num) => "Gs. " + miles(dec(v), 0);
export const usd = (v: Num) => {
  const d = dec(v);
  return "USD " + miles(d, d.isInteger() ? 0 : 2);
};
export const plata = (v: Num, m: Moneda) => (m === "USD" ? usd(v) : gs(v));

/** Total en guaraníes, redondeado al guaraní. Devuelve null si falta la cotización. */
export function aGs(importe: Num, moneda: Moneda, cotizacion: Num): Decimal | null {
  if (moneda === "PYG") return dec(importe).toDecimalPlaces(0);
  if (dec(cotizacion).lte(0)) return null;
  return dec(importe).times(dec(cotizacion)).toDecimalPlaces(0);
}

/** "1300.5" → "1.300,5" para mostrar dentro del campo. */
export function mostrarCampo(canon: string): string {
  if (!canon) return "";
  const [e, f] = canon.split(".");
  const ent = e.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return f === undefined ? ent : ent + "," + f;
}

/**
 * Lo escrito → número con punto decimal. En Paraguay "1.300" es mil trescientos,
 * así que el punto separa miles; un punto recién tecleado al final vale como coma.
 */
export function leerCampo(escrito: string, anterior: string, decimales: number): string {
  let t = escrito.replace(/[^\d.,]/g, "");
  const pegado = Math.abs(escrito.length - anterior.length) > 1;
  if (decimales > 0) {
    if (!pegado && t.endsWith(".") && t.length > anterior.length) t = t.slice(0, -1) + ",";
    if (pegado) {
      const p = t.lastIndexOf("."), c = t.lastIndexOf(",");
      if (p > c && /\.\d{1,2}$/.test(t)) t = t.slice(0, p).replace(/[.,]/g, "") + "," + t.slice(p + 1);
      else if (c > p && /,\d{3}$/.test(t) && (p >= 0 ? false : t.split(",").length > 2)) t = t.replace(/,/g, "");
    }
  } else if (pegado) {
    t = t.replace(/[.,]\d{1,2}$/, "");
  }
  const i = t.indexOf(",");
  let ent = (i >= 0 ? t.slice(0, i) : t).replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 13);
  if (decimales === 0 || i < 0) return ent;
  if (ent === "") ent = "0";
  return ent + "." + t.slice(i + 1).replace(/\D/g, "").slice(0, decimales);
}
