"use client";
import { BookOpen, CalendarCheck, House, LogOut, Menu, ReceiptText, Scale, Search, Settings, ShoppingBag, Smartphone, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/cliente";
import { Avisador, Boton, Dialogo } from "./ui";

const TODOS: [string, string, LucideIcon][] = [
  ["/", "Inicio", House], ["/compras", "Compras", ShoppingBag], ["/carli", "Carli", BookOpen], ["/creditos", "HH y MZ", Smartphone],
  ["/gastos", "Gastos del local", Store], ["/balance", "Balance mensual", Scale], ["/cierre", "Cierre del día", CalendarCheck],
  ["/historial", "Historial y búsqueda", Search], ["/ajustes", "Ajustes", Settings],
];
export async function salir() {
  await supabase().auth.signOut();
  window.location.href = "/login";
}

export function Marco({ children, nombre }: { children: React.ReactNode; nombre: string }) {
  const ruta = usePathname();
  const [mas, setMas] = useState(false);
  const [activo, setActivo] = useState<boolean | null>(null);
  // Las pantallas se arman en el teléfono: la fecha de "hoy" nunca sale del servidor.
  const [montado, setMontado] = useState(false);
  const es = (r: string) => (r === "/" ? ruta === "/" : ruta.startsWith(r));

  useEffect(() => {
    setMontado(true);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    supabase().rpc("es_activo").then(({ data, error }) => setActivo(error ? true : !!data)); // la base igual rechaza todo si no está habilitado
  }, []);
  useEffect(() => setMas(false), [ruta]);

  if (activo === false) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6 pt-24">
        <h1 className="text-2xl font-bold">Tu usuario todavía no está habilitado</h1>
        <p>Pedile al administrador que lo active en Ajustes, en la sección Usuarios.</p>
        <Boton onClick={salir}>Cerrar sesión</Boton>
      </main>
    );
  }
  const item = "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.72rem] font-semibold";
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_1fr]">
      <Avisador />
      <nav aria-label="Principal" className="sticky top-0 hidden h-dvh flex-col bg-tinta p-4 text-white lg:flex">
        <span className="flex items-center gap-2 px-3 py-4 text-lg font-bold"><ReceiptText aria-hidden />{nombre}</span>
        {TODOS.map(([r, t, I]) => (
          <Link key={r} href={r} aria-current={es(r) ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium ${es(r) ? "bg-white text-tinta" : "text-white/80 hover:text-white"}`}><I size={19} aria-hidden />{t}</Link>
        ))}
        <button type="button" onClick={salir} className="mt-auto flex min-h-11 items-center gap-3 px-3 text-white/80 hover:text-white"><LogOut size={19} aria-hidden />Cerrar sesión</button>
      </nav>
      <main className="mx-auto w-full max-w-5xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-8 lg:py-8">
        <Suspense fallback={<p className="py-10 text-center text-tenue">Cargando…</p>}>{montado && children}</Suspense>
      </main>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-linea bg-papel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TODOS.slice(0, 4).map(([r, t, I]) => (
          <Link key={r} href={r} aria-current={es(r) ? "page" : undefined} className={`${item} ${es(r) ? "text-tinta" : "text-tenue"}`}><I size={22} strokeWidth={es(r) ? 2.5 : 1.8} aria-hidden />{t}</Link>
        ))}
        <button type="button" onClick={() => setMas(true)} className={`${item} ${TODOS.slice(4).some(([r]) => es(r)) ? "text-tinta" : "text-tenue"}`}><Menu size={22} aria-hidden />Más</button>
      </nav>
      <Dialogo abierto={mas} cerrar={() => setMas(false)} titulo="Más">
        <div className="divide-y divide-linea">
          {TODOS.slice(4).map(([r, t, I]) => <Link key={r} href={r} onClick={() => setMas(false)} className="flex min-h-14 items-center gap-4 font-medium"><I size={22} aria-hidden />{t}</Link>)}
          <button type="button" onClick={salir} className="flex min-h-14 w-full items-center gap-4 font-medium"><LogOut size={22} aria-hidden />Cerrar sesión</button>
        </div>
      </Dialogo>
    </div>
  );
}
