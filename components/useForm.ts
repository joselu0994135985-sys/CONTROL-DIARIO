"use client";
import { useState } from "react";

/** Estado de un formulario como un solo objeto de textos. */
export function useForm<T extends object>(inicial: T) {
  const [f, setF] = useState<T>(inicial);
  const poner = <K extends keyof T>(k: K) => (v: T[K]) => setF((x) => ({ ...x, [k]: v }));
  const texto = (k: keyof T) => ({ value: (f[k] as string) ?? "", onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) });
  return { f, setF, poner, texto };
}
export const limpio = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null || v === undefined ? "" : typeof v === "number" ? String(v) : v]));
