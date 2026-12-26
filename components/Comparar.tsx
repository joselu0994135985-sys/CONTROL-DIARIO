import { gs } from "@/lib/dinero";
import { renglones } from "@/lib/reportes";
import type { Informe } from "@/lib/tipos";
import { Aviso } from "./ui";

/** Lo que cambió entre la foto guardada y los datos actuales. */
export const diferencias = (foto: Informe, actual: Informe) => {
  const a = renglones(foto), b = renglones(actual);
  return a.flatMap(([n, v], i) => (v !== b[i][1] ? [{ n, antes: v, ahora: b[i][1] }] : []));
};
export function Diferencias({ foto, actual }: { foto: Informe; actual: Informe }) {
  const d = diferencias(foto, actual);
  if (!d.length) return null;
  return (
    <Aviso>
      <b>Hubo cambios después del último cierre.</b> La foto guardada se conserva; si querés, volvé a cerrar para guardar una versión nueva.
      <ul className="mt-2 space-y-1">{d.map((x) => <li key={x.n}>{x.n}: {gs(x.antes)} → {gs(x.ahora)}</li>)}</ul>
    </Aviso>
  );
}
