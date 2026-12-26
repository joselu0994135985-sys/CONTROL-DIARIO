"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/cliente";
import { mensaje, rpc, useDatos } from "@/lib/datos";
import { corta, fechaHora } from "@/lib/fechas";
import type { ArchivoGuardado } from "@/lib/tipos";
import { ListaArchivos } from "./Archivos";
import { avisar, Aviso, Boton, Campo, CampoDinero, Carga, Dialogo, Panel, type Tono } from "./ui";

/** Última cotización que cargó el usuario. Si no hay ninguna, queda vacío: nunca se inventa. */
export function useCotizacion() {
  const [c, setC] = useState<{ valor: string; fecha: string } | null>(null);
  useEffect(() => {
    supabase().from("cotizaciones").select("valor, fecha").order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => data && setC({ valor: String(data.valor), fecha: data.fecha }));
  }, []);
  return c;
}

export function CampoCotizacion({ valor, onCambio, sugerida, opcional }: { valor: string; onCambio: (v: string) => void; sugerida: { valor: string; fecha: string } | null; opcional?: boolean }) {
  return (
    <Campo nombre={opcional ? "Cotización del dólar (opcional)" : "Cotización del dólar"}
      ayuda={sugerida && valor === sugerida.valor ? `Es la que cargaste el ${corta(sugerida.fecha)}. Cambiala si fue otra.` : undefined}>
      <CampoDinero valor={valor} onCambio={onCambio} moneda="cotizacion" pendiente={!opcional} />
    </Campo>
  );
}

/**
 * Graba con la función indicada. La clave única se genera una vez por formulario:
 * tocar dos veces o reintentar sin señal no duplica el movimiento.
 */
export function useGuardar(funcion: string, id: string | null) {
  const clave = useRef("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [pendiente, setPendiente] = useState<{ datos: Record<string, unknown>; listo: (id: string) => void } | null>(null);
  const [motivo, setMotivo] = useState("");

  async function guardar(datos: Record<string, unknown>, listo: (id: string) => void) {
    if (guardando) return;
    clave.current ||= crypto.randomUUID();
    setGuardando(true); setError("");
    try {
      const r = await rpc<string>(funcion, { p: { ...datos, id: id ?? undefined, clave: clave.current } });
      setPendiente(null);
      listo(r);
    } catch (e) {
      if (String((e as Error)?.message).startsWith("DIA_CERRADO") && !datos.motivo) setPendiente({ datos, listo });
      else { setPendiente(null); setError(mensaje(e)); }
    } finally {
      setGuardando(false);
    }
  }
  const dialogo = (
    <Dialogo abierto={!!pendiente} cerrar={() => setPendiente(null)} titulo="Ese día ya está cerrado">
      <div className="space-y-4">
        <p>Podés corregirlo. La foto del cierre se conserva y el cambio queda en el historial con el motivo.</p>
        <Campo nombre="Motivo de la corrección"><textarea className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        <Boton className="w-full" disabled={!motivo.trim() || guardando} onClick={() => pendiente && guardar({ ...pendiente.datos, motivo }, pendiente.listo)}>Guardar corrección</Boton>
      </div>
    </Dialogo>
  );
  return { guardar, guardando, error, setError, dialogo };
}

export function BarraGuardar({ children, error, ocupado, guardando, tono, texto }: { children?: ReactNode; error: string; ocupado?: boolean; guardando: boolean; tono?: Tono; texto: string }) {
  return (
    <div className="space-y-3">
      {error && <Aviso tono="deuda">{error}</Aviso>}
      {children}
      <Boton type="submit" tono={tono} className="min-h-14 w-full text-lg" disabled={guardando || ocupado}>{guardando ? "Guardando…" : ocupado ? "Esperá, subiendo el archivo…" : texto}</Boton>
    </div>
  );
}

export function useArchivosDe(tipo: string, id: string | null) {
  return useDatos<ArchivoGuardado[]>(async () => {
    if (!id) return [];
    const { data, error } = await supabase().from("v_archivos").select("*").eq("tipo", tipo).eq("abrir_id", id).order("created_at");
    if (error) throw error;
    return data;
  }, [tipo, id]);
}

/** Al pie de un movimiento ya guardado: archivos, cambios y anulación. */
export function PieRegistro({ tipo, tabla, id, volver, anulado }: { tipo: string; tabla: string; id: string; volver: string; anulado: boolean }) {
  const router = useRouter();
  const archivos = useArchivosDe(tipo, id);
  const cambios = useDatos(async () => {
    const { data, error } = await supabase().from("historial_modificaciones").select("id, accion, antes, despues, motivo, created_at, usuario_id")
      .eq("tabla", tabla).eq("registro_id", id).order("id", { ascending: false }).limit(50);
    if (error) throw error;
    return data;
  }, [tabla, id]);
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function anular() {
    setOcupado(true); setError("");
    try {
      await rpc("anular_movimiento", { p_tipo: tipo, p_id: id, p_motivo: motivo });
      avisar("Movimiento anulado");
      router.replace(volver);
    } catch (e) { setError(mensaje(e)); setOcupado(false); }
  }
  return (
    <div className="mt-6 space-y-4">
      {!!archivos.datos?.length && <Panel titulo="Comprobantes guardados"><ListaArchivos archivos={archivos.datos} /></Panel>}
      <Panel titulo="Historial de este registro">
        {!cambios.datos ? <Carga error={cambios.error} /> : <ul className="divide-y divide-linea">{cambios.datos.map((c) => <Cambio key={c.id} c={c} />)}</ul>}
      </Panel>
      {!anulado && <Boton tono="peligro" className="w-full" onClick={() => setAbierto(true)}>Anular este movimiento</Boton>}
      <Dialogo abierto={abierto} cerrar={() => setAbierto(false)} titulo="¿Anular este movimiento?">
        <div className="space-y-4">
          <p>Deja de sumar en los totales y saldos. No se borra: queda en el historial como anulado, y no se puede volver atrás.</p>
          <Campo nombre="Motivo"><textarea className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
          {error && <Aviso tono="deuda">{error}</Aviso>}
          <Boton tono="deuda" className="w-full" disabled={!motivo.trim() || ocupado} onClick={anular}>Sí, anular</Boton>
        </div>
      </Dialogo>
    </div>
  );
}

const NOMBRES: Record<string, string> = {
  fecha: "Fecha", importe: "Importe", moneda: "Moneda", cotizacion: "Cotización", total_gs: "Total en Gs.", total_original: "Total", descripcion: "Descripción",
  observaciones: "Observaciones", importe_gs: "Guaraníes", importe_usd: "Dólares", numero_factura: "Número de factura", referencia: "Referencia", titular: "Titular",
  cuenta_destino: "Cuenta", producto: "Producto", modelo: "Modelo", marca: "Marca", capacidad: "Capacidad", color: "Color", cantidad: "Cantidad",
  precio_unitario: "Precio unitario", aplicado_gs: "Descontado de la deuda", nombre: "Nombre", activo: "Activo", rol: "Rol", tipo: "Tipo", numero: "Número",
  incluido_en_compras: "También cargado en Compras", proveedor_id: "Proveedor", categoria_id: "Categoría", proveedor_credito_id: "Proveedor",
  banco_id: "Banco", banco_origen_id: "Banco de origen", banco_destino_id: "Banco de destino",
};
type FilaCambio = { accion: string; antes: Record<string, unknown> | null; despues: Record<string, unknown> | null; motivo: string | null; created_at: string };
const ver = (v: unknown) => (v === null || v === undefined || v === "" ? "vacío" : v === true ? "sí" : v === false ? "no" : /^[0-9a-f-]{36}$/.test(String(v)) ? "otro" : String(v));
export function Cambio({ c, titulo }: { c: FilaCambio; titulo?: string }) {
  const campos = c.antes && c.despues ? Object.keys(NOMBRES).filter((k) => k in c.despues! && String(c.antes![k]) !== String(c.despues![k])) : [];
  return (
    <li className="px-4 py-3 text-[0.95rem]">
      <div className="flex justify-between gap-3"><span className="font-semibold first-letter:uppercase">{titulo ? `${titulo}: ` : ""}{c.accion}</span><span className="text-sm whitespace-nowrap text-tenue">{fechaHora(c.created_at)}</span></div>
      {campos.map((k) => <div key={k} className="text-tenue">{NOMBRES[k]}: {/_id$/.test(k) ? "se cambió" : `${ver(c.antes![k])} → ${ver(c.despues![k])}`}</div>)}
      {c.motivo && <div>Motivo: {c.motivo}</div>}
    </li>
  );
}
