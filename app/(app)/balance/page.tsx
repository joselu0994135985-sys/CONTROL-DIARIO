"use client";
import { useState } from "react";
import { Diferencias } from "@/components/Comparar";
import { Exportar } from "@/components/Exportar";
import { Periodo, usePeriodo } from "@/components/Periodo";
import { avisar, Aviso, Barra, Boton, Carga, Dato, Estado, Panel, Titulo, Vacio } from "@/components/ui";
import { mensaje, rpc, useDatos } from "@/lib/datos";
import { dec, gs, num } from "@/lib/dinero";
import { fechaHora } from "@/lib/fechas";
import { informe, reporteBalance } from "@/lib/reportes";
import { supabase } from "@/lib/supabase/cliente";
import type { Informe } from "@/lib/tipos";

export default function Balance() {
  const p = usePeriodo("mes");
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const { datos: d, error: e2, recargar } = useDatos(async () => {
    const [i, c] = await Promise.all([informe(p.desde, p.hasta), supabase().from("cierres_mensuales").select("id, version, datos, created_at").eq("periodo", p.desde).order("version", { ascending: false })]);
    if (c.error) throw c.error;
    return { i, cierres: c.data as { id: string; version: number; datos: Informe; created_at: string }[] };
  }, [p.desde, p.hasta]);
  async function cerrar() {
    setOcupado(true); setError("");
    try { await rpc("cerrar_mes", { p_periodo: p.desde }); avisar("Cierre del mes guardado"); await recargar(); } catch (e) { setError(mensaje(e)); }
    setOcupado(false);
  }
  const T = ({ t }: { t: string }) => <h3 className="bg-fondo/60 px-4 py-2 text-sm font-semibold text-tenue">{t}</h3>;
  return (
    <div>
      <Titulo>Balance mensual</Titulo>
      <Periodo p={p} modos={["mes"]} />
      {!d ? <Carga error={e2} reintentar={recargar} /> : (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          {d.cierres[0] && <div className="lg:col-span-2"><Diferencias foto={d.cierres[0].datos} actual={d.i} /></div>}
          <Panel titulo="Resumen financiero">
            <T t="Lo que se compró y se gastó" />
            <Dato nombre="Compras de mercadería" valor={gs(d.i.compras.total_gs)} tono="text-compra" />
            <Dato nombre="Gastos del local" valor={gs(d.i.gastos.total_gs)} tono="text-gasto" />
            <T t="Dinero utilizado y retiros a crédito" />
            <Dato nombre="Utilizado de Carli" valor={gs(d.i.carli.utilizado)} />
            <Dato nombre="Retiros de HH" valor={gs(d.i.creditos.HH.retirado)} />
            <Dato nombre="Retiros de MZ" valor={gs(d.i.creditos.MZ.retirado)} />
            <T t="Pagos de deudas (no son gastos)" />
            <Dato nombre="Devuelto a Carli" valor={gs(d.i.carli.devuelto)} tono="text-pago" />
            <Dato nombre="Pagos a HH" valor={gs(d.i.creditos.HH.pagado)} tono="text-pago" />
            <Dato nombre="Pagos a MZ" valor={gs(d.i.creditos.MZ.pagado)} tono="text-pago" />
            <T t="Lo que queda debiendo al cierre" />
            <Dato nombre={d.i.carli.saldo < 0 ? "Carli (a favor)" : "Carli"} valor={gs(Math.abs(d.i.carli.saldo))} />
            <Dato nombre="HH" valor={gs(d.i.creditos.HH.saldo)} />
            <Dato nombre="MZ" valor={gs(d.i.creditos.MZ.saldo)} />
            <div className="border-t border-linea"><Dato nombre="Total de compromisos pendientes" valor={gs(d.i.compromisos)} fuerte tono="text-deuda" /></div>
          </Panel>
          <div className="space-y-4">
            <Panel titulo="Mercadería ingresada, sin duplicar">
              <Dato nombre="Compras registradas" valor={gs(d.i.compras.total_gs)} />
              <Dato nombre="Retiros a crédito no cargados en Compras" valor={gs(dec(d.i.creditos.HH.retirado_fuera_compras).plus(d.i.creditos.MZ.retirado_fuera_compras))} />
              <div className="border-t border-linea"><Dato nombre="Total" valor={gs(d.i.mercaderia_total)} fuerte /></div>
            </Panel>
            <Panel titulo="Compras por proveedor">
              <Dato nombre="Productos" valor={num(d.i.compras.productos)} /><Dato nombre="Unidades" valor={num(d.i.compras.unidades)} />
              <div className="border-t border-linea">{!d.i.compras.por_proveedor.length ? <Vacio>Sin compras este mes.</Vacio> : d.i.compras.por_proveedor.map((x) => <Dato key={x.nombre} nombre={x.nombre} valor={gs(x.total_gs)} />)}</div>
            </Panel>
            <Panel titulo="Cuenta de Carli" accion={<Estado>{d.i.carli.estado}</Estado>}><Dato nombre="Utilizado" valor={gs(d.i.carli.utilizado)} /><Dato nombre="Transferido" valor={gs(d.i.carli.devuelto)} /></Panel>
            <Panel titulo="HH y MZ combinados">
              {([["Retirado", "retirado"], ["Pagado", "pagado"], ["Saldo pendiente", "saldo"]] as const).map(([n, k]) => <Dato key={k} nombre={n} valor={gs(dec(d.i.creditos.HH[k]).plus(d.i.creditos.MZ[k]))} fuerte={k === "saldo"} />)}
            </Panel>
            <Panel titulo="Gastos por categoría">
              {!d.i.gastos.por_categoria.length ? <Vacio>Sin gastos este mes.</Vacio> : <ul className="divide-y divide-linea">{d.i.gastos.por_categoria.map((c) => <li key={c.nombre} className="px-4 py-2.5"><span className="flex justify-between gap-3"><span>{c.nombre}</span><b className="font-semibold">{gs(c.total_gs)}</b></span><Barra valor={c.total_gs} maximo={Math.max(...d.i.gastos.por_categoria.map((y) => y.total_gs))} color="gasto" /></li>)}</ul>}
              <div className="border-t border-linea"><Dato nombre="Total general" valor={gs(d.i.gastos.total_gs)} fuerte /></div>
            </Panel>
            <Exportar armar={async () => reporteBalance(d.i, "Balance mensual")} />
            {error && <Aviso tono="deuda">{error}</Aviso>}
            <Boton className="w-full" disabled={ocupado} onClick={cerrar}>{d.cierres.length ? "Volver a cerrar el mes" : "Cerrar mes"}</Boton>
            {d.cierres.length > 0 && <Panel titulo="Cierres guardados"><ul className="divide-y divide-linea">{d.cierres.map((c) => <li key={c.id} className="space-y-2 px-4 py-3"><span className="flex justify-between"><span className="font-medium">Versión {c.version}</span><span className="text-sm text-tenue">{fechaHora(c.created_at)}</span></span><Exportar armar={async () => ({ ...reporteBalance(c.datos, "Cierre mensual"), archivo: `Cierre_${p.desde.slice(0, 7)}_v${c.version}` })} /></li>)}</ul></Panel>}
          </div>
        </div>
      )}
    </div>
  );
}
