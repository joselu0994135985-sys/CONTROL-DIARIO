"use client";
import { useState } from "react";
import { diferencias, Diferencias } from "@/components/Comparar";
import { Exportar } from "@/components/Exportar";
import { Calendario, Periodo, usePeriodo } from "@/components/Periodo";
import { avisar, Aviso, Boton, Carga, Dato, Dialogo, Panel, Titulo } from "@/components/ui";
import { mensaje, rpc, useDatos } from "@/lib/datos";
import { gs } from "@/lib/dinero";
import { fechaHora, finMes, inicioMes, larga } from "@/lib/fechas";
import { informe, renglones, reporteBalance } from "@/lib/reportes";
import { supabase } from "@/lib/supabase/cliente";
import type { Informe } from "@/lib/tipos";

export default function Cierre() {
  const p = usePeriodo("dia");
  const [confirmar, setConfirmar] = useState(false), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const { datos: d, error: e2, recargar } = useDatos(async () => {
    const [i, c, m] = await Promise.all([
      informe(p.fecha, p.fecha),
      supabase().from("cierres_diarios").select("id, version, datos, created_at").eq("fecha", p.fecha).order("version", { ascending: false }),
      supabase().from("cierres_diarios").select("fecha").gte("fecha", inicioMes(p.fecha)).lte("fecha", finMes(p.fecha)),
    ]);
    if (c.error) throw c.error;
    return { f: p.fecha, i, cierres: c.data as { id: string; version: number; datos: Informe; created_at: string }[], cerrados: new Set((m.data ?? []).map((x) => x.fecha as string)) };
  }, [p.fecha]);
  async function cerrar() {
    setOcupado(true); setError("");
    try { await rpc("cerrar_dia", { p_fecha: p.fecha }); avisar("Día cerrado"); setConfirmar(false); await recargar(); } catch (e) { setError(mensaje(e)); }
    setOcupado(false);
  }
  const ult = d?.cierres[0];
  const alDia = d && ult && !diferencias(ult.datos, d.i).length;
  return (
    <div>
      <Titulo>Cierre del día</Titulo>
      <Periodo p={p} modos={["dia"]} />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel><Calendario fecha={p.fecha} onElegir={p.setFecha} montos={{}} color="compra" cerrados={d?.cerrados} /></Panel>
        {!d || d.f !== p.fecha ? <Carga error={e2} reintentar={recargar} /> : (
          <div className="space-y-4">
            {alDia && <Aviso tono="pago">Día cerrado el {fechaHora(ult.created_at)}. Los números no cambiaron desde entonces.</Aviso>}
            {ult && <Diferencias foto={ult.datos} actual={d.i} />}
            <Panel className="divide-y divide-linea">{renglones(d.i).map(([n, v], k) => <Dato key={n} nombre={n === "Saldo con Carli" && v < 0 ? "Saldo con Carli (a favor)" : n} valor={gs(n === "Saldo con Carli" ? Math.abs(v) : v)} fuerte={k === 11} />)}</Panel>
            {!alDia && <Boton className="min-h-14 w-full text-lg" onClick={() => setConfirmar(true)}>{ult ? "Volver a cerrar el día" : "Cerrar día"}</Boton>}
            {d.cierres.length > 0 && <Panel titulo="Informes guardados"><ul className="divide-y divide-linea">{d.cierres.map((c) => <li key={c.id} className="space-y-2 px-4 py-3"><span className="flex justify-between"><span className="font-medium">Versión {c.version}</span><span className="text-sm text-tenue">{fechaHora(c.created_at)}</span></span><Exportar armar={async () => ({ ...reporteBalance(c.datos, "Cierre diario"), archivo: `Cierre_${p.fecha}_v${c.version}` })} /></li>)}</ul></Panel>}
          </div>
        )}
      </div>
      <Dialogo abierto={confirmar} cerrar={() => setConfirmar(false)} titulo="¿Cerrar este día?">
        <div className="space-y-4">
          <p>Se guarda una foto de los números del {larga(p.fecha)}. Después, para corregir ese día va a hacer falta un administrador y un motivo. Los pagos de deudas en días siguientes se registran normalmente.</p>
          {error && <Aviso tono="deuda">{error}</Aviso>}
          <Boton className="w-full" disabled={ocupado} onClick={cerrar}>{ocupado ? "Cerrando…" : "Cerrar día"}</Boton>
        </div>
      </Dialogo>
    </div>
  );
}
