"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Exportar } from "@/components/Exportar";
import { Movimientos } from "@/components/Movimientos";
import { Periodo, usePeriodo } from "@/components/Periodo";
import { Carga, Dato, Estado, Panel, Titulo } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { gs } from "@/lib/dinero";
import { hoy } from "@/lib/fechas";
import { informe, reporteCarli, traerMovimientos } from "@/lib/reportes";

export default function Carli() {
  const p = usePeriodo("mes", useSearchParams().get("fecha"));
  const ahora = useDatos(() => informe(hoy(), hoy()), []);
  const { datos: d, error, recargar } = useDatos(async () => {
    const [i, m] = await Promise.all([informe(p.desde, p.hasta), traerMovimientos(["carli_recibido", "carli_utilizado", "carli_transferencia"], p.desde, p.hasta)]);
    return { i, m: m.reverse() };
  }, [p.desde, p.hasta]);
  const c = ahora.datos?.carli;
  return (
    <div>
      <Titulo>Cuenta corriente de Carli</Titulo>
      {!c ? <Carga error={ahora.error} reintentar={ahora.recargar} /> : (
        <section className="mb-5 rounded-xl bg-papel p-4">
          <div className="flex items-center justify-between gap-3"><span className="text-tenue">{c.saldo < 0 ? "Saldo a favor" : "Saldo pendiente"}</span><Estado>{c.estado}</Estado></div>
          <p className={`mt-1 text-3xl font-bold tracking-tight ${c.saldo > 0 ? "text-deuda" : c.saldo < 0 ? "text-compra" : "text-pago"}`}>{gs(Math.abs(c.saldo))}</p>
          <div className="mt-3 grid grid-cols-2 gap-4 border-t border-linea pt-3 text-[0.95rem]"><span><span className="block text-tenue">Total utilizado</span><b className="font-semibold">{gs(c.utilizado_total)}</b></span><span><span className="block text-tenue">Total devuelto</span><b className="font-semibold">{gs(c.devuelto_total)}</b></span></div>
        </section>
      )}
      <div className="mb-6 grid gap-2 sm:grid-cols-2">
        <Link href="/carli/dinero" className="flex min-h-14 items-center justify-center rounded-lg bg-deuda px-3 text-center font-semibold text-white">Registrar dinero utilizado</Link>
        <Link href="/carli/transferencia" className="flex min-h-14 items-center justify-center rounded-lg bg-pago px-3 text-center font-semibold text-white">Registrar transferencia</Link>
      </div>
      <Periodo p={p} />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {!d ? <Carga error={error} reintentar={recargar} /> : (
          <>
            <div className="space-y-4">
              <Panel className="divide-y divide-linea">
                <Dato nombre="Utilizado" valor={gs(d.i.carli.utilizado)} tono="text-deuda" />
                <Dato nombre="Devuelto" valor={gs(d.i.carli.devuelto)} tono="text-pago" />
                {d.i.carli.recibido > 0 && <Dato nombre="Recibido (no suma a la deuda)" valor={gs(d.i.carli.recibido)} />}
                <Dato nombre={d.i.carli.saldo < 0 ? "Saldo a favor al cierre" : "Saldo al cierre"} valor={gs(Math.abs(d.i.carli.saldo))} fuerte />
              </Panel>
              <Exportar armar={() => reporteCarli(p.desde, p.hasta)} />
            </div>
            <Panel titulo="Movimientos"><Movimientos lista={d.m} vacio="Sin movimientos con Carli en este período." /></Panel>
          </>
        )}
      </div>
    </div>
  );
}
