"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { num } from "@/lib/dinero";
import { corta, diaSemana, finMes, hoy, inicioMes, inicioSemana, larga, nombreMes, sumarDias, sumarMeses } from "@/lib/fechas";
import { Opciones } from "./ui";

export type Modo = "dia" | "semana" | "mes";
export function usePeriodo(modoInicial: Modo, fechaInicial?: string | null) {
  const [modo, setModo] = useState<Modo>(modoInicial);
  const [fecha, setFecha] = useState(fechaInicial && /^\d{4}-\d\d-\d\d$/.test(fechaInicial) ? fechaInicial : hoy());
  const desde = modo === "dia" ? fecha : modo === "semana" ? inicioSemana(fecha) : inicioMes(fecha);
  const hasta = modo === "dia" ? fecha : modo === "semana" ? sumarDias(desde, 6) : finMes(fecha);
  const nombre = modo === "dia" ? larga(fecha) : modo === "semana" ? `${corta(desde)} al ${corta(hasta)}` : nombreMes(fecha);
  return { modo, setModo, fecha, setFecha, desde, hasta, nombre };
}
export type EstadoPeriodo = ReturnType<typeof usePeriodo>;

export function Periodo({ p, modos = ["dia", "mes"] }: { p: EstadoPeriodo; modos?: Modo[] }) {
  const mover = (n: number) => {
    const f = p.modo === "dia" ? sumarDias(p.fecha, n) : p.modo === "semana" ? sumarDias(p.fecha, 7 * n) : sumarMeses(p.fecha, n);
    p.setFecha(f > hoy() ? hoy() : f);
  };
  const T = { dia: "Día", semana: "Semana", mes: "Mes" };
  return (
    <div className="space-y-3">
      {modos.length > 1 && <Opciones nombre="Período" valor={p.modo} opciones={modos.map((m) => [m, T[m]])} onCambio={p.setModo} />}
      <div className="flex items-center gap-1 rounded-lg bg-papel">
        <button type="button" aria-label="Anterior" onClick={() => mover(-1)} className="grid size-12 shrink-0 place-items-center"><ChevronLeft /></button>
        <label className="relative flex min-h-12 flex-1 items-center justify-center text-center font-semibold">
          <span className="first-letter:uppercase">{p.nombre}</span>
          <input aria-label="Elegir fecha" type={p.modo === "mes" ? "month" : "date"} max={p.modo === "mes" ? hoy().slice(0, 7) : hoy()} value={p.modo === "mes" ? p.fecha.slice(0, 7) : p.fecha}
            onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* el navegador lo abre solo */ } }}
            onChange={(e) => e.target.value && p.setFecha(e.target.value.length === 7 ? e.target.value + "-01" : e.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        <button type="button" aria-label="Siguiente" disabled={p.hasta >= hoy()} onClick={() => mover(1)} className="grid size-12 shrink-0 place-items-center disabled:opacity-25"><ChevronRight /></button>
      </div>
    </div>
  );
}

/** Calendario del mes con el total de cada día. */
export function Calendario({ fecha, onElegir, montos, color, cerrados }: { fecha: string; onElegir: (f: string) => void; montos: Record<string, number>; color: string; cerrados?: Set<string> }) {
  const ini = inicioMes(fecha), fin = Number(finMes(fecha).slice(8));
  const h = hoy();
  const abreviar = (n: number) => (n >= 1e6 ? num(n / 1e6) + " M" : n >= 1000 ? num(n / 1000) + " mil" : num(n));
  return (
    <div className="grid grid-cols-7 gap-1 p-3 text-center">
      {["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].map((d) => <span key={d} className="pb-1 text-xs font-semibold text-tenue">{d}</span>)}
      {Array.from({ length: diaSemana(ini) }, (_, i) => <span key={"v" + i} />)}
      {Array.from({ length: fin }, (_, i) => {
        const f = ini.slice(0, 8) + String(i + 1).padStart(2, "0");
        const m = montos[f], sel = f === fecha;
        return (
          <button key={f} type="button" disabled={f > h} aria-pressed={sel} aria-label={larga(f)} onClick={() => onElegir(f)}
            className={`flex min-h-12 flex-col items-center justify-center rounded-md leading-tight disabled:opacity-30 ${sel ? "bg-tinta text-white" : m || cerrados?.has(f) ? "bg-fondo" : ""} ${f === h && !sel ? "ring-1 ring-tinta" : ""}`}>
            <span className="font-semibold">{i + 1}</span>
            {!!m && <span className="text-[0.65rem] font-semibold" style={{ color: sel ? "#fff" : `var(--color-${color})` }}>{abreviar(m)}</span>}
            {cerrados?.has(f) && <span className="text-[0.65rem] font-semibold" style={{ color: sel ? "#fff" : "var(--color-pago)" }}>cerrado</span>}
          </button>
        );
      })}
    </div>
  );
}
