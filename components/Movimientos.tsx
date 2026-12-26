import Link from "next/link";
import { gs, plata } from "@/lib/dinero";
import { corta } from "@/lib/fechas";
import { COLOR_TIPO, NOMBRE_TIPO, rutaMov, type Movimiento } from "@/lib/tipos";
import { Estado, Vacio } from "./ui";

export function Movimientos({ lista, vacio = "Todavía no hay movimientos." }: { lista: Movimiento[]; vacio?: string }) {
  if (!lista.length) return <Vacio>{vacio}</Vacio>;
  return (
    <ul className="divide-y divide-linea">
      {lista.map((m) => (
        <li key={m.tipo + m.id}>
          <Link href={rutaMov(m.tipo, m.abrir_id)} className={`flex items-start justify-between gap-4 px-4 py-3 active:bg-fondo ${m.anulado ? "opacity-60" : ""}`}>
            <span className="min-w-0">
              <span className={`line-clamp-2 font-medium ${m.anulado ? "line-through" : ""}`}>{m.titulo}</span>
              <span className="mt-0.5 block text-sm text-tenue">
                <b className="font-semibold" style={{ color: `var(--color-${COLOR_TIPO[m.tipo]})` }}>{NOMBRE_TIPO[m.tipo]}</b>
                {m.contraparte && m.contraparte !== "Carli" ? `, ${m.contraparte}` : ""}{m.categoria && m.categoria !== m.titulo ? `, ${m.categoria}` : ""}, {corta(m.fecha)}
              </span>
              {(m.anulado || m.tipo === "retiro") && <span className="mt-1 block"><Estado>{m.anulado ? "ANULADO" : m.estado}</Estado></span>}
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-semibold whitespace-nowrap">{gs(m.total_gs)}</span>
              {m.moneda === "USD" && <span className="block text-sm whitespace-nowrap text-tenue">{plata(m.importe, "USD")}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
