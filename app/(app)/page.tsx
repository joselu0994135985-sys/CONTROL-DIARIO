"use client";
import { ArrowDownToLine, Banknote, Camera, HandCoins, PencilLine, Send, ShoppingBag, Smartphone, Store, BookOpen, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { Movimientos } from "@/components/Movimientos";
import { Aviso, avisar, Boton, Campo, CampoDinero, Carga, Dialogo, Panel } from "@/components/ui";
import { mensaje, rpc, useDatos } from "@/lib/datos";
import { gs, num } from "@/lib/dinero";
import { corta, hoy, larga, nombreMes } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";
import type { Informe, Panel as TPanel } from "@/lib/tipos";

const Grafico = dynamic(() => import("@/components/Grafico"), { ssr: false, loading: () => <div className="h-64" /> });

const ACCESOS: [string, string, LucideIcon, string][] = [
  ["Escanear factura", "/compras/nueva?escanear=1", Camera, "compra"], ["Compra manual", "/compras/nueva", PencilLine, "compra"],
  ["Dinero de Carli", "/carli/dinero", Banknote, "deuda"], ["Transferir a Carli", "/carli/transferencia", Send, "pago"],
  ["Retiro de HH", "/creditos/retiro?proveedor=HH", ArrowDownToLine, "deuda"], ["Retiro de MZ", "/creditos/retiro?proveedor=MZ", ArrowDownToLine, "deuda"],
  ["Pagar crédito", "/creditos/pago", HandCoins, "pago"], ["Gasto del local", "/gastos/nuevo", Store, "gasto"],
];

export default function Inicio() {
  const { datos: d, error, recargar } = useDatos(async () => {
    const [panel, serie] = await Promise.all([rpc<TPanel>("panel"), rpc<{ mes: string; compras: number; gastos: number }[]>("serie_mensual", { p_hasta: hoy() })]);
    return { panel, serie };
  }, []);
  if (!d) return <Carga error={error} reintentar={recargar} />;
  const { panel: p, serie } = d;
  return (
    <div className="space-y-6">
      {error && <Aviso>No se pudo actualizar: {error}</Aviso>}
      <header className="flex items-start justify-between gap-4">
        <p className="pt-2 font-medium first-letter:uppercase">{larga(p.fecha)}</p>
        <Cotizacion c={p.cotizacion} alGuardar={recargar} />
      </header>
      <Deuda i={p.mes} />

      <section aria-label="Accesos rápidos" className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8">
        {ACCESOS.map(([t, r, I, c]) => (
          <Link key={t} href={r} className="flex flex-col items-center gap-1.5 text-center text-[0.8rem] leading-tight font-medium">
            <span className="grid size-14 place-items-center rounded-2xl text-white" style={{ background: `var(--color-${c})` }}><I size={24} aria-hidden /></span>{t}
          </Link>
        ))}
      </section>

      <section aria-label="Módulos" className="grid gap-3 sm:grid-cols-2">
        <Modulo r="/compras" t="Compras" I={ShoppingBag} c="compra" a={["Hoy", gs(p.dia.compras.total_gs)]} b={[nombreMes(p.fecha), gs(p.mes.compras.total_gs)]} />
        <Modulo r="/carli" t="Cuenta de Carli" I={BookOpen} c="deuda" a={["Utilizado este mes", gs(p.mes.carli.utilizado)]} b={["Devuelto este mes", gs(p.mes.carli.devuelto)]} />
        <Modulo r="/creditos" t="Créditos HH y MZ" I={Smartphone} c="deuda" a={["Dispositivos sin pagar, HH", num(p.mes.creditos.HH.dispositivos_pendientes)]} b={["Dispositivos sin pagar, MZ", num(p.mes.creditos.MZ.dispositivos_pendientes)]} />
        <Modulo r="/gastos" t="Gastos del local" I={Store} c="gasto" a={["Hoy", gs(p.dia.gastos.total_gs)]} b={[nombreMes(p.fecha), gs(p.mes.gastos.total_gs)]} />
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel titulo="Últimos movimientos" accion={<Link href="/historial" className="font-semibold text-compra">Ver todos</Link>}>
          <Movimientos lista={p.ultimos} vacio="Cuando registres una compra, un pago o un gasto, va a aparecer acá." />
        </Panel>
        <div className="space-y-6">
          <Panel titulo="Compras y gastos por mes"><Grafico datos={serie} /></Panel>
          <Link href="/cierre" className="flex min-h-14 items-center justify-center rounded-lg bg-tinta text-lg font-semibold text-white">{p.dia_cerrado ? "Ver el cierre de hoy" : "Cerrar día"}</Link>
        </div>
      </div>
    </div>
  );
}

/** Lo primero que se necesita saber: cuánto se debe y a quién. */
function Deuda({ i }: { i: Informe }) {
  const partes = [
    { n: "Carli", v: i.carli.saldo, r: "/carli", c: "#f08a7c" },
    { n: "HH", v: i.creditos.HH.saldo, r: "/creditos/HH", c: "#f5c26b" },
    { n: "MZ", v: i.creditos.MZ.saldo, r: "/creditos/MZ", c: "#8fb7f7" },
  ];
  return (
    <section aria-label="Deuda total" className="rounded-2xl bg-tinta p-5 text-white">
      <h1 className="font-medium text-white/80">{i.compromisos > 0 ? "Debés en total" : "Sin deudas pendientes"}</h1>
      <p className="mt-1 text-[clamp(1.9rem,9vw,3rem)] leading-none font-bold tracking-tight">{gs(i.compromisos)}</p>
      <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
        {i.compromisos > 0 && partes.filter((p) => p.v > 0).map((p) => <span key={p.n} style={{ flex: p.v, background: p.c }} />)}
      </div>
      <ul className="mt-3 divide-y divide-white/15 sm:grid sm:grid-cols-3 sm:gap-4 sm:divide-y-0">
        {partes.map((p) => (
          <li key={p.n}>
            <Link href={p.r} className="flex min-h-11 items-center justify-between gap-3">
              <span className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: p.c }} aria-hidden />{p.n}</span>
              <span className="font-semibold">{p.v < 0 ? `A favor ${gs(-p.v)}` : p.v === 0 ? "Saldada" : gs(p.v)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Modulo({ r, t, I, c, a, b }: { r: string; t: string; I: LucideIcon; c: string; a: [string, string]; b: [string, string] }) {
  return (
    <Link href={r} className="block rounded-xl bg-papel p-4 active:opacity-80">
      <span className="flex items-center gap-2 font-semibold"><I size={20} style={{ color: `var(--color-${c})` }} aria-hidden />{t}</span>
      {[a, b].map(([n, v]) => <span key={n} className="mt-2 flex items-baseline justify-between gap-3"><span className="text-sm text-tenue first-letter:uppercase">{n}</span><span className="font-bold">{v}</span></span>)}
    </Link>
  );
}

function Cotizacion({ c, alGuardar }: { c: TPanel["cotizacion"]; alGuardar: () => void }) {
  const [abierto, setAbierto] = useState(false), [v, setV] = useState(""), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  async function guardar() {
    setOcupado(true);
    const { error } = await supabase().from("cotizaciones").insert({ valor: v, fecha: hoy() });
    setOcupado(false);
    if (error) return setError(mensaje(error));
    setAbierto(false); setV(""); setError(""); avisar("Cotización guardada"); alGuardar();
  }
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className="shrink-0 rounded-lg bg-papel px-3 py-1.5 text-right">
        <span className="block text-xs text-tenue">{c ? `Dólar al ${corta(c.fecha)}` : "Dólar"}</span>
        <span className="block font-bold">{c ? gs(c.valor) : "Cargar cotización"}</span>
      </button>
      <Dialogo abierto={abierto} cerrar={() => setAbierto(false)} titulo="Cotización del dólar">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
          <p>La nueva cotización se usa para lo que registres desde ahora. Lo ya cargado no cambia.</p>
          <Campo nombre="Guaraníes por dólar"><CampoDinero valor={v} onCambio={setV} moneda="cotizacion" /></Campo>
          {error && <Aviso tono="deuda">{error}</Aviso>}
          <Boton type="submit" className="w-full" disabled={!v || ocupado}>Guardar cotización</Boton>
        </form>
      </Dialogo>
    </>
  );
}
