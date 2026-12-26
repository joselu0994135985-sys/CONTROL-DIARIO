"use client";
import { Camera, Paperclip, PencilLine } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Exportar } from "@/components/Exportar";
import { Calendario, Periodo, usePeriodo } from "@/components/Periodo";
import { Barra, Carga, Dato, Panel, Titulo, Vacio } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { gs, num, plata, usd } from "@/lib/dinero";
import { corta, finMes, inicioMes } from "@/lib/fechas";
import { informe, reporteCompras, traerCompras } from "@/lib/reportes";

export default function Compras() {
  const q = useSearchParams();
  const p = usePeriodo(q.get("ver") === "mes" ? "mes" : "dia", q.get("fecha"));
  const mes = useDatos(() => informe(inicioMes(p.fecha), finMes(p.fecha)), [inicioMes(p.fecha)]);
  const { datos: d, error, recargar } = useDatos(async () => {
    const [i, lista] = await Promise.all([informe(p.desde, p.hasta), p.modo === "dia" ? traerCompras(p.desde, p.hasta) : []]);
    return { i, lista, clave: p.desde + p.modo };
  }, [p.desde, p.hasta, p.modo]);
  const listo = d?.clave === p.desde + p.modo;
  return (
    <div>
      <Titulo>Compras de mercadería</Titulo>
      <div className="mb-5 grid grid-cols-2 gap-2">
        <Link href="/compras/nueva?escanear=1" className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-compra font-semibold text-white"><Camera size={20} aria-hidden />Escanear factura</Link>
        <Link href="/compras/nueva" className="flex min-h-14 items-center justify-center gap-2 rounded-lg border border-[#b9c3cf] bg-papel font-semibold"><PencilLine size={20} aria-hidden />Registro manual</Link>
      </div>
      <Periodo p={p} />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {p.modo === "dia" && <Panel><Calendario fecha={p.fecha} onElegir={p.setFecha} color="compra" montos={Object.fromEntries((mes.datos?.compras.por_fecha ?? []).map((x) => [x.fecha, x.total_gs]))} /></Panel>}
        {!d || !listo ? <Carga error={error} reintentar={recargar} /> : (
          <>
            <Panel className="divide-y divide-linea">
              <Dato nombre="Total gastado" valor={gs(d.i.compras.total_gs)} fuerte tono="text-compra" />
              <Dato nombre="Comprado en dólares" valor={usd(d.i.compras.total_usd)} />
              <Dato nombre="Comprado en guaraníes" valor={gs(d.i.compras.total_pyg)} />
              <Dato nombre="Productos" valor={num(d.i.compras.productos)} />
              <Dato nombre="Unidades" valor={num(d.i.compras.unidades)} />
            </Panel>
            <Panel titulo="Por proveedor">
              {!d.i.compras.por_proveedor.length ? <Vacio>Sin compras en este período.</Vacio> : (
                <ul className="divide-y divide-linea">{d.i.compras.por_proveedor.map((x) => (
                  <li key={x.nombre} className="px-4 py-3"><span className="flex justify-between gap-3"><span className="font-medium">{x.nombre}</span><b className="font-semibold">{gs(x.total_gs)}</b></span>
                    <span className="text-sm text-tenue">{num(x.unidades)} {x.unidades === 1 ? "unidad" : "unidades"}</span><Barra valor={x.total_gs} maximo={d.i.compras.por_proveedor[0].total_gs} color="compra" /></li>
                ))}</ul>
              )}
            </Panel>
            {p.modo === "dia" ? (
              <Panel titulo="Compras del día">
                {!d.lista.length ? <Vacio>No hay compras este día.</Vacio> : (
                  <ul className="divide-y divide-linea">{d.lista.map((c) => (
                    <li key={c.id}><Link href={`/compras/nueva?id=${c.id}`} className="block px-4 py-3 active:bg-fondo">
                      <span className="flex justify-between gap-3 font-semibold"><span className="flex items-center gap-1.5">{c.proveedores.nombre}{c.facturas.length > 0 && <Paperclip size={15} aria-label="Con factura" />}</span><span>{gs(c.total_gs)}</span></span>
                      {c.detalle_compras.map((i) => <span key={i.id} className="mt-1 flex justify-between gap-3 text-[0.95rem] text-tenue"><span>{i.cantidad} × {i.producto}</span><span className="whitespace-nowrap">{plata(i.total_original, c.moneda)}</span></span>)}
                    </Link></li>
                  ))}</ul>
                )}
              </Panel>
            ) : (
              <>
                <Panel titulo="Por fecha">
                  {!d.i.compras.por_fecha.length ? <Vacio>Sin compras este mes.</Vacio> : (
                    <ul className="divide-y divide-linea">{d.i.compras.por_fecha.map((x) => (
                      <li key={x.fecha}><button type="button" onClick={() => { p.setFecha(x.fecha); p.setModo("dia"); }} className="flex min-h-12 w-full items-center justify-between px-4"><span>{corta(x.fecha)} <span className="text-sm text-tenue">{num(x.unidades)} u.</span></span><b className="font-semibold">{gs(x.total_gs)}</b></button></li>
                    ))}</ul>
                  )}
                </Panel>
                <Panel titulo="Productos más comprados">
                  {!d.i.compras.mas_comprados.length ? <Vacio>Sin compras este mes.</Vacio> : (
                    <ul className="divide-y divide-linea">{d.i.compras.mas_comprados.map((x) => <li key={x.nombre} className="flex justify-between gap-4 px-4 py-3"><span>{x.nombre}</span><span className="text-right whitespace-nowrap"><b className="font-semibold">{num(x.unidades)} u.</b><span className="block text-sm text-tenue">{gs(x.total_gs)}</span></span></li>)}</ul>
                  )}
                </Panel>
              </>
            )}
            <Exportar key={p.desde + p.modo} armar={() => reporteCompras(p.desde, p.hasta)} />
          </>
        )}
      </div>
    </div>
  );
}
