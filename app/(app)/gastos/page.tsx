"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Exportar } from "@/components/Exportar";
import { Movimientos } from "@/components/Movimientos";
import { Periodo, usePeriodo } from "@/components/Periodo";
import { Barra, Carga, Dato, Panel, Titulo, Vacio } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { gs } from "@/lib/dinero";
import { informe, reporteGastos, traerMovimientos } from "@/lib/reportes";

export default function Gastos() {
  const p = usePeriodo("mes", useSearchParams().get("fecha"));
  const { datos: d, error, recargar } = useDatos(async () => {
    const [i, m] = await Promise.all([informe(p.desde, p.hasta), traerMovimientos(["gasto"], p.desde, p.hasta)]);
    return { g: i.gastos, m: m.reverse() };
  }, [p.desde, p.hasta]);
  const cats = [...(d?.g.por_categoria ?? [])].sort((a, b) => b.total_gs - a.total_gs);
  return (
    <div>
      <Titulo>Gastos del local</Titulo>
      <Link href="/gastos/nuevo" className="mb-5 flex min-h-14 items-center justify-center rounded-lg bg-gasto text-lg font-semibold text-white">Registrar gasto</Link>
      <Periodo p={p} modos={["dia", "semana", "mes"]} />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {!d ? <Carga error={error} reintentar={recargar} /> : (
          <>
            <div className="space-y-4">
              <Panel><Dato nombre="Total de gastos" valor={gs(d.g.total_gs)} fuerte tono="text-gasto" /></Panel>
              <Panel titulo="Por categoría">{!cats.length ? <Vacio>Sin gastos en este período.</Vacio> : <ul className="divide-y divide-linea">{cats.map((c) => <li key={c.nombre} className="px-4 py-3"><span className="flex justify-between gap-3"><span className="font-medium">{c.nombre}</span><b className="font-semibold">{gs(c.total_gs)}</b></span><Barra valor={c.total_gs} maximo={cats[0].total_gs} color="gasto" /></li>)}</ul>}</Panel>
              <Exportar armar={() => reporteGastos(p.desde, p.hasta)} />
              <Link href="/historial?ver=archivos&tipo=gasto" className="flex min-h-12 items-center justify-center font-semibold text-compra">Ver todos los comprobantes</Link>
            </div>
            <Panel titulo="Detalle"><Movimientos lista={d.m} vacio="Sin gastos en este período." /></Panel>
          </>
        )}
      </div>
    </div>
  );
}
