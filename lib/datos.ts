"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase/cliente";

/** Mensaje claro para cualquier error de la base, la red o la app. */
export function mensaje(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/failed to fetch|load failed|networkerror|network request/i.test(m)) return "No hay conexión. Revisá internet y probá de nuevo; lo que cargaste sigue en pantalla.";
  if (/jwt|not authenticated|permission denied/i.test(m)) return "Tu sesión venció o tu usuario no tiene permiso. Volvé a ingresar.";
  if (/duplicate key/i.test(m)) return "Ya existe un registro con ese nombre o número.";
  return m.replace(/^DIA_CERRADO:\s*/, "");
}

/** Carga datos y los vuelve a pedir al regresar a la app, para ver lo cargado desde otro dispositivo. */
export function useDatos<T>(pedir: () => Promise<T>, deps: unknown[], alRegresar = true) {
  const [datos, setDatos] = useState<T>();
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const turno = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fn = useCallback(pedir, deps);
  const recargar = useCallback(async () => {
    const n = ++turno.current;
    setCargando(true);
    try {
      const d = await fn();
      if (n === turno.current) { setDatos(d); setError(""); }
    } catch (e) {
      if (n === turno.current) setError(mensaje(e));
    } finally {
      if (n === turno.current) setCargando(false);
    }
  }, [fn]);
  useEffect(() => {
    recargar();
    if (!alRegresar) return; // en formularios no se recarga: borraría lo que se está escribiendo
    const alVolver = () => document.visibilityState === "visible" && recargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [recargar, alRegresar]);
  return { datos, error, cargando, recargar };
}

export async function rpc<T>(nombre: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(nombre, args);
  if (error) throw error;
  return data as T;
}

type Pagina = { range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: unknown }> };
/** Supabase devuelve hasta 1.000 filas por pedido: acá se piden todas las páginas. */
export async function todas<T>(consulta: () => Pagina): Promise<T[]> {
  const filas: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta().range(i, i + 999);
    if (error) throw error;
    filas.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) return filas;
  }
}
