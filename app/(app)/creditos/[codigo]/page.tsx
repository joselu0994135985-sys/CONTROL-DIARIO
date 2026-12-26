"use client";
import { Paperclip } from "lucide-react";
import Link from "next/link";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Exportar } from "@/components/Exportar";
import { Periodo, usePeriodo } from "@/components/Periodo";
import { Carga, Dato, Estado, Opciones, Panel, Titulo, Vacio } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { gs, num, usd } from "@/lib/dinero";
import { corta, hoy } from "@/lib/fechas";
import { informe, reporteCredito, traerPagos, traerRetiros } from "@/lib/reportes";
import type { LineaCredito } from "@/lib/tipos";

type Ver = "pendientes" | "retiros" | "pagos";
export default function Cuenta() {
  const cod = String(useParams().codigo).toUpperCase() as "HH" | "MZ";
  if (cod !== "HH" && cod !== "MZ") notFound();
  const q = useSearchParams();
  const p = usePeriodo("mes", q.get("fecha"));
  const [ver, setVer] = useState<Ver>((q.get("ver") as Ver) ?? "pendientes");
  const total = useDatos(async () => {
    const [i, r] = await Promise.all([informe("2000-01-01", hoy()), traerRetiros(cod, "2000-01-01", hoy())]);
    return { c: i.creditos[cod], pend: r.filter((x) => x.saldo_gs > 0).reverse() };
  }, [cod]);
  const per = useDatos(async () => {
    const [i, r, g] = await Promise.all([informe(p.desde, p.hasta), traerRetiros(cod, p.desde, p.hasta), traerPagos(cod, p.desde, p.hasta)]);
    return { c: i.creditos[cod], r, g };
  }, [cod, p.desde, p.hasta]);
  if (!total.datos) return <Carga error={total.error} reintentar={total.recargar} />;
  const { c, pend } = total.datos;
  return (
    <div>
      <Titulo extra={<Link href={`/creditos/${cod === "HH" ? "MZ" : "HH"}`} className="font-semibold text-compra">Ir a {cod === "HH" ? "MZ" : "HH"}</Link>}>Cuenta corriente {cod}</Titulo>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel className="divide-y divide-linea">
          <Dato nombre="Saldo pendiente" valor={gs(c.saldo)} fuerte tono={c.saldo > 0 ? "text-deuda" : "text-pago"} />
          <Dato nombre="Total retirado a crédito" valor={gs(c.retirado)} />
          <Dato nombre="Total pagado" valor={gs(c.pagado)} />
          <Dato nombre="Dispositivos retirados" valor={num(c.dispositivos_retirados)} />
          <Dato nombre="Dispositivos pendientes" valor={num(c.dispositivos_pendientes)} />
          <Dato nombre="Dispositivos pagados" valor={num(c.dispositivos_pagados)} />
        </Panel>
        <div className="space-y-4">
          <Link href={`/creditos/retiro?proveedor=${cod}`} className="flex min-h-14 items-center justify-center rounded-lg bg-deuda font-semibold text-white">Nuevo retiro a crédito</Link>
          <Opciones nombre="Ver" valor={ver} opciones={[["pendientes", "Por pagar"], ["retiros", "Retiros"], ["pagos", "Pagos"]]} onCambio={setVer} />
          {ver !== "pendientes" && <Periodo p={p} modos={["mes", "dia"]} />}
        </div>
      </div>
      <div className="mt-5">
        {ver === "pendientes" ? (
          <Panel titulo="Dispositivos por pagar">{pend.length ? <ul className="divide-y divide-linea">{pend.map((l) => <Linea key={l.id} l={l} />)}</ul> : <Vacio>No le debés nada a {cod}.</Vacio>}</Panel>
        ) : !per.datos ? <Carga error={per.error} reintentar={per.recargar} /> : (
          <div className="space-y-4">
            <Panel className="divide-y divide-linea">
              <Dato nombre="Retirado en el período" valor={gs(per.datos.c.retirado)} /><Dato nombre="Pagado en el período" valor={gs(per.datos.c.pagado)} />
              {per.datos.c.desembolsado !== per.datos.c.pagado && <Dato nombre="Desembolsado a la cotización de cada pago" valor={gs(per.datos.c.desembolsado)} />}
              <Dato nombre="Saldo pendiente al cierre" valor={gs(per.datos.c.saldo)} fuerte />
            </Panel>
            {ver === "retiros" ? (
              <Panel titulo="Retiros">{per.datos.r.length ? <ul className="divide-y divide-linea">{per.datos.r.map((l) => <Linea key={l.id} l={l} />)}</ul> : <Vacio>Sin retiros en este período.</Vacio>}</Panel>
            ) : (
              <Panel titulo="Pagos">{per.datos.g.length ? (
                <ul className="divide-y divide-linea">{per.datos.g.map((g) => (
                  <li key={g.id}><Link href={`/creditos/pago?id=${g.id}`} className="flex justify-between gap-4 px-4 py-3 active:bg-fondo">
                    <span><span className="flex items-center gap-1.5 font-medium">{g.dispositivo}{g.con_comprobante && <Paperclip size={15} className="shrink-0" aria-label="Con comprobante" />}</span><span className="text-sm text-tenue">Pagado el {corta(g.fecha)}{g.banco ? ` desde ${g.banco}` : ""}. Retirado el {corta(g.fecha_retiro)}</span></span>
                    <span className="text-right font-semibold whitespace-nowrap text-pago">{gs(g.aplicado_gs)}{g.moneda === "USD" && <span className="block text-sm font-normal text-tenue">{usd(g.importe)}</span>}</span>
                  </Link></li>
                ))}</ul>
              ) : <Vacio>Sin pagos en este período.</Vacio>}</Panel>
            )}
            <Exportar armar={() => reporteCredito(cod, p.desde, p.hasta)} />
          </div>
        )}
      </div>
    </div>
  );
}

function Linea({ l }: { l: LineaCredito }) {
  return (
    <li className="px-4 py-3">
      <Link href={`/creditos/retiro?id=${l.retiro_id}`} className="flex justify-between gap-4">
        <span><span className="font-medium">{l.cantidad > 1 ? `${l.cantidad} × ` : ""}{l.dispositivo}</span><span className="block text-sm text-tenue">Retirado el {corta(l.fecha)}{l.ultimo_pago ? `, último pago ${corta(l.ultimo_pago)}` : ""}</span></span>
        <span className="text-right"><span className="font-semibold whitespace-nowrap">{gs(l.total_gs)}</span>{l.moneda === "USD" && <span className="block text-sm whitespace-nowrap text-tenue">{usd(l.total_original)}</span>}</span>
      </Link>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="space-y-1"><Estado>{l.estado}</Estado>{l.estado === "PAGADO PARCIALMENTE" && <span className="block text-sm text-tenue">Faltan {gs(l.saldo_gs)}</span>}</span>
        {l.saldo_gs > 0 && <Link href={`/creditos/pago?detalle=${l.id}`} className="flex min-h-11 items-center rounded-lg bg-pago px-4 font-semibold text-white">Registrar pago</Link>}
      </div>
    </li>
  );
}
