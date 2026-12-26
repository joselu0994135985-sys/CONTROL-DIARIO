"use client";
import Link from "next/link";
import { Carga, Dato, Estado, Panel, Titulo } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { dec, gs, num } from "@/lib/dinero";
import { hoy, inicioMes, nombreMes } from "@/lib/fechas";
import { informe } from "@/lib/reportes";

export default function Creditos() {
  const { datos: i, error, recargar } = useDatos(() => informe(inicioMes(hoy()), hoy()), []);
  if (!i) return <Carga error={error} reintentar={recargar} />;
  return (
    <div>
      <Titulo>Créditos de proveedores</Titulo>
      <div className="grid gap-5 sm:grid-cols-2">
        {(["HH", "MZ"] as const).map((k) => {
          const c = i.creditos[k];
          return (
            <section key={k} className="rounded-xl bg-papel">
              <Link href={`/creditos/${k}`} className="block p-4">
                <span className="flex items-center justify-between"><span className="text-xl font-bold">{k}</span><Estado>{c.saldo > 0 ? "DEUDA PENDIENTE" : "CUENTA SALDADA"}</Estado></span>
                <span className={`mt-2 block text-3xl font-bold tracking-tight ${c.saldo > 0 ? "text-deuda" : "text-pago"}`}>{gs(c.saldo)}</span>
                <span className="mt-1 block text-tenue">{c.dispositivos_pendientes ? `${num(c.dispositivos_pendientes)} ${c.dispositivos_pendientes === 1 ? "dispositivo" : "dispositivos"} sin terminar de pagar` : "Todo pagado"}</span>
              </Link>
              <div className="grid grid-cols-2 gap-2 px-4 pb-3">
                <Link href={`/creditos/retiro?proveedor=${k}`} className="flex min-h-12 items-center justify-center rounded-lg bg-deuda text-center font-semibold text-white">Nuevo retiro</Link>
                <Link href={`/creditos/pago?proveedor=${k}`} className="flex min-h-12 items-center justify-center rounded-lg bg-pago text-center font-semibold text-white">Registrar pago</Link>
              </div>
              <Link href={`/creditos/${k}`} className="flex min-h-12 items-center justify-center border-t border-linea font-semibold text-compra">Ver cuenta corriente de {k}</Link>
            </section>
          );
        })}
      </div>
      <Panel titulo={`Ambas cuentas, ${nombreMes(hoy())}`} className="mt-5">
        <div className="divide-y divide-linea">
          <Dato nombre="Retirado" valor={gs(dec(i.creditos.HH.retirado).plus(i.creditos.MZ.retirado))} />
          <Dato nombre="Pagado" valor={gs(dec(i.creditos.HH.pagado).plus(i.creditos.MZ.pagado))} />
          <Dato nombre="Saldo pendiente" valor={gs(dec(i.creditos.HH.saldo).plus(i.creditos.MZ.saldo))} fuerte />
        </div>
      </Panel>
    </div>
  );
}
