"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import { leerCampo, mostrarCampo, type Moneda } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";

const TONOS = {
  tinta: "bg-tinta text-white", compra: "bg-compra text-white", pago: "bg-pago text-white", deuda: "bg-deuda text-white",
  gasto: "bg-gasto text-white", borde: "bg-papel border border-[#b9c3cf] text-tinta", peligro: "bg-papel border border-deuda text-deuda",
};
export type Tono = keyof typeof TONOS;

export function Boton({ tono = "tinta", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tono?: Tono }) {
  return (
    <button type="button" {...p}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold active:opacity-80 disabled:opacity-50 ${TONOS[tono]} ${className}`} />
  );
}

export function Panel({ titulo, accion, children, className = "" }: { titulo?: string; accion?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`overflow-hidden rounded-xl bg-papel ${className}`}>
      {titulo && (
        <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3">
          <h2 className="font-semibold">{titulo}</h2>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function Titulo({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[1.65rem] leading-tight font-bold tracking-tight">{children}</h1>
      {extra}
    </div>
  );
}

/** Renglón etiqueta / importe. */
export function Dato({ nombre, valor, fuerte, tono }: { nombre: ReactNode; valor: ReactNode; fuerte?: boolean; tono?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <span className={fuerte ? "font-semibold" : "text-tenue"}>{nombre}</span>
      <span className={`text-right whitespace-nowrap ${fuerte ? "text-lg font-bold" : "font-medium"} ${tono ?? ""}`}>{valor}</span>
    </div>
  );
}

const ESTADOS: Record<string, string> = {
  PENDIENTE: "bg-deuda-s text-deuda", "DEUDA PENDIENTE": "bg-deuda-s text-deuda", "PAGADO PARCIALMENTE": "bg-aviso-s text-aviso",
  PAGADO: "bg-pago-s text-pago", "CUENTA SALDADA": "bg-pago-s text-pago", "SALDO A FAVOR": "bg-compra-s text-compra", ANULADO: "bg-fondo text-tenue",
};
export function Estado({ children }: { children: string }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap ${ESTADOS[children] ?? "bg-fondo text-tenue"}`}>{children}</span>;
}

export function Aviso({ tono = "aviso", children }: { tono?: "aviso" | "deuda" | "pago" | "compra"; children: ReactNode }) {
  const c = { aviso: "bg-aviso-s text-aviso", deuda: "bg-deuda-s text-deuda", pago: "bg-pago-s text-pago", compra: "bg-compra-s text-compra" }[tono];
  return <div role={tono === "deuda" ? "alert" : "status"} className={`rounded-lg px-4 py-3 text-[0.95rem] ${c}`}>{children}</div>;
}

export function Carga({ error, reintentar }: { error?: string; reintentar?: () => void }) {
  if (error) {
    return (
      <div className="space-y-3">
        <Aviso tono="deuda">{error}</Aviso>
        {reintentar && <Boton tono="borde" onClick={reintentar}>Reintentar</Boton>}
      </div>
    );
  }
  return <p role="status" className="py-10 text-center text-tenue">Cargando…</p>;
}
export const Vacio = ({ children }: { children: ReactNode }) => <p className="px-4 py-6 text-center text-tenue">{children}</p>;

export function Campo({ nombre, ayuda, children, className = "" }: { nombre: string; ayuda?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-semibold">{nombre}</span>
      {children}
      {ayuda && <span className="mt-1 block text-sm text-tenue">{ayuda}</span>}
    </label>
  );
}

export function CampoFecha({ valor, onCambio, min, pendiente }: { valor: string; onCambio: (v: string) => void; min?: string; pendiente?: boolean }) {
  return <input type="date" required className={`campo ${pendiente && !valor ? "pendiente" : ""}`} value={valor} min={min} max={hoy()} onChange={(e) => onCambio(e.target.value)} />;
}

export function CampoDinero({ valor, onCambio, moneda, pendiente, disabled, id }: { valor: string; onCambio: (v: string) => void; moneda: Moneda | "cotizacion"; pendiente?: boolean; disabled?: boolean; id?: string }) {
  const dec = moneda === "PYG" ? 0 : 2;
  const ref = useRef<HTMLInputElement>(null);
  const desdeFinal = useRef<number | null>(null);
  const texto = mostrarCampo(dec === 0 ? valor.split(".")[0] : valor);
  // El cursor queda en su lugar aunque se agreguen puntos de miles.
  useLayoutEffect(() => {
    if (desdeFinal.current !== null && ref.current && document.activeElement === ref.current) {
      const p = Math.max(0, ref.current.value.length - desdeFinal.current);
      ref.current.setSelectionRange(p, p);
    }
    desdeFinal.current = null;
  });
  return (
    <span className="relative block">
      <input id={id} ref={ref} disabled={disabled} inputMode={dec ? "decimal" : "numeric"} autoComplete="off" placeholder="0"
        className={`campo pr-14 text-right font-semibold disabled:opacity-60 ${pendiente && !valor ? "pendiente" : ""}`} value={texto}
        onChange={(e) => {
          desdeFinal.current = e.target.value.length - (e.target.selectionStart ?? e.target.value.length);
          onCambio(leerCampo(e.target.value, texto, dec));
        }} />
      <span className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-sm text-tenue">{moneda === "USD" ? "USD" : "Gs."}</span>
    </span>
  );
}

export function Opciones<T extends string>({ valor, opciones, onCambio, nombre, pendiente }: { valor: T | ""; opciones: [T, string][]; onCambio: (v: T) => void; nombre: string; pendiente?: boolean }) {
  return (
    <div role="radiogroup" aria-label={nombre} className={`grid auto-cols-fr grid-flow-col overflow-hidden rounded-lg border ${pendiente && !valor ? "border-aviso bg-aviso-s" : "border-[#b9c3cf] bg-papel"}`}>
      {opciones.map(([v, t]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => onCambio(v)}
          className={`min-h-[46px] px-2 font-semibold ${valor === v ? "bg-tinta text-white" : "text-tenue"}`}>{t}</button>
      ))}
    </div>
  );
}

export function Dialogo({ abierto, cerrar, titulo, children }: { abierto: boolean; cerrar: () => void; titulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog ref={ref} onClose={cerrar} aria-label={titulo} onClick={(e) => e.target === ref.current && cerrar()} className="bg-papel p-0 text-tinta">
      {abierto && (
        <div className="max-h-[88dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-xl font-bold">{titulo}</h2>
            <button type="button" onClick={cerrar} className="-m-2 p-2 font-semibold text-tenue">Cerrar</button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Barra proporcional para comparar importes de una lista. */
export function Barra({ valor, maximo, color }: { valor: number; maximo: number; color: string }) {
  return (
    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fondo">
      <span className="block h-full rounded-full" style={{ width: `${maximo > 0 ? Math.max(2, (valor / maximo) * 100) : 0}%`, background: `var(--color-${color})` }} />
    </span>
  );
}

let avisarGlobal: (t: string) => void = () => {};
export const avisar = (t: string) => avisarGlobal(t);
export function Avisador() {
  const [t, setT] = useState("");
  useEffect(() => { avisarGlobal = setT; return () => { avisarGlobal = () => {}; }; }, []);
  useEffect(() => { if (t) { const x = setTimeout(() => setT(""), 3500); return () => clearTimeout(x); } }, [t]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex justify-center px-4">
      {t && <span className="rounded-lg bg-tinta px-5 py-3 font-semibold text-white shadow-lg">{t}</span>}
    </div>
  );
}
