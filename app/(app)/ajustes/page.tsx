"use client";
import { useState } from "react";
import { avisar, Aviso, Boton, Campo, CampoDinero, Carga, Opciones, Panel, Titulo } from "@/components/ui";
import { mensaje, useDatos } from "@/lib/datos";
import { gs } from "@/lib/dinero";
import { corta, hoy } from "@/lib/fechas";
import { supabase } from "@/lib/supabase/cliente";

type Fila = { id: string; nombre: string; activo: boolean };
export default function Ajustes() {
  const { datos: d, error, recargar } = useDatos(async () => {
    const sb = supabase();
    const r = await Promise.all([
      sb.from("cotizaciones").select("id, fecha, valor").order("fecha", { ascending: false }).order("created_at", { ascending: false }).limit(10),
      sb.from("bancos").select("id, nombre, activo").order("nombre"),
      sb.from("cuentas_bancarias").select("id, numero, titular, activo, bancos(nombre)").order("titular"),
      sb.from("categorias_gastos").select("id, nombre, activo").order("orden").order("nombre"),
      sb.from("proveedores").select("id, nombre, activo").order("nombre"),
      sb.from("usuarios").select("id, email, nombre, rol, activo").order("created_at"),
      sb.auth.getUser(),
    ]);
    for (const x of r) if (x.error) throw x.error;
    const [cot, bancos, cuentas, categorias, proveedores, usuarios, yo] = r;
    return {
      cot: cot.data!, bancos: bancos.data as Fila[], categorias: categorias.data as Fila[], proveedores: proveedores.data as Fila[], usuarios: usuarios.data!, yo: yo.data.user?.id,
      cuentas: (cuentas.data as unknown as { id: string; numero: string; titular: string; activo: boolean; bancos: { nombre: string } }[]).map((c) => ({ id: c.id, nombre: `${c.titular}, ${c.bancos.nombre} ${c.numero}`, activo: c.activo })),
    };
  }, []);
  if (!d) return <Carga error={error} reintentar={recargar} />;
  const admin = d.usuarios.find((u) => u.id === d.yo)?.rol === "admin";
  return (
    <div>
      <Titulo>Ajustes</Titulo>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel titulo="Cotización del dólar"><NuevaCotizacion alGuardar={recargar} /><ul className="divide-y divide-linea border-t border-linea">{d.cot.map((c) => <li key={c.id} className="flex justify-between px-4 py-2.5"><span className="text-tenue">{corta(c.fecha)}</span><b className="font-semibold">{gs(c.valor)}</b></li>)}</ul></Panel>
        <Panel titulo="Cuentas de destino"><NuevaCuenta bancos={d.bancos.filter((b) => b.activo)} alGuardar={recargar} /><Lista tabla="cuentas_bancarias" filas={d.cuentas} alGuardar={recargar} /></Panel>
        <Catalogo titulo="Bancos" tabla="bancos" filas={d.bancos} alGuardar={recargar} placeholder="Nombre del banco" />
        <Catalogo titulo="Categorías de gastos" tabla="categorias_gastos" filas={d.categorias} alGuardar={recargar} placeholder="Nueva categoría" />
        <Catalogo titulo="Proveedores de compras" tabla="proveedores" filas={d.proveedores} alGuardar={recargar} placeholder="Nuevo proveedor" />
        <Panel titulo="Usuarios">
          <ul className="divide-y divide-linea">{d.usuarios.map((u) => (
            <li key={u.id} className="space-y-3 px-4 py-3">
              <span className="block"><span className="block truncate font-medium">{u.email}</span><span className="text-sm text-tenue">{u.id === d.yo ? "Sos vos. " : ""}{u.rol === "admin" ? "Administrador" : "Operador"}, {u.activo ? "habilitado" : "sin acceso"}</span></span>
              {admin && u.id !== d.yo && <Usuario u={u} alGuardar={recargar} />}
            </li>
          ))}</ul>
          <p className="border-t border-linea px-4 py-3 text-sm text-tenue">Los usuarios nuevos se crean en Supabase y entran sin acceso hasta que un administrador los habilita acá. Solo un administrador puede corregir días cerrados.</p>
        </Panel>
      </div>
    </div>
  );
}

function useAccion(alGuardar: () => void) {
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  async function hacer(f: () => PromiseLike<{ error: unknown }>, ok: string) {
    setOcupado(true); setError("");
    const r = await Promise.resolve(f()).catch((error) => ({ error }));
    setOcupado(false);
    if (r.error) { setError(mensaje(r.error)); return false; }
    avisar(ok); alGuardar(); return true;
  }
  return { error, ocupado, hacer };
}
function NuevaCotizacion({ alGuardar }: { alGuardar: () => void }) {
  const [v, setV] = useState(""), a = useAccion(alGuardar);
  return (
    <form className="space-y-3 p-4" onSubmit={async (e) => { e.preventDefault(); if (await a.hacer(() => supabase().from("cotizaciones").insert({ valor: v, fecha: hoy() }), "Cotización guardada")) setV(""); }}>
      <Campo nombre="Guaraníes por dólar, hoy"><CampoDinero valor={v} onCambio={setV} moneda="cotizacion" /></Campo>
      {a.error && <Aviso tono="deuda">{a.error}</Aviso>}
      <Boton type="submit" className="w-full" disabled={!v || a.ocupado}>Guardar cotización</Boton>
    </form>
  );
}
function NuevaCuenta({ bancos, alGuardar }: { bancos: Fila[]; alGuardar: () => void }) {
  const [b, setB] = useState(""), [n, setN] = useState(""), [t, setT] = useState(""), a = useAccion(alGuardar);
  return (
    <form className="grid grid-cols-2 gap-3 border-b border-linea p-4" onSubmit={async (e) => { e.preventDefault(); if (await a.hacer(() => supabase().from("cuentas_bancarias").insert({ banco_id: b, numero: n.trim(), titular: t.trim() }), "Cuenta agregada")) { setN(""); setT(""); } }}>
      <Campo nombre="Banco"><select className="campo" required value={b} onChange={(e) => setB(e.target.value)}><option value="">Elegí</option>{bancos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Campo>
      <Campo nombre="Número de cuenta"><input className="campo" required autoComplete="off" value={n} onChange={(e) => setN(e.target.value)} /></Campo>
      <Campo nombre="Titular" className="col-span-2"><input className="campo" required autoComplete="off" value={t} onChange={(e) => setT(e.target.value)} /></Campo>
      {a.error && <div className="col-span-2"><Aviso tono="deuda">{a.error}</Aviso></div>}
      <Boton type="submit" className="col-span-2" disabled={a.ocupado}>Agregar cuenta</Boton>
    </form>
  );
}
function Catalogo({ titulo, tabla, filas, alGuardar, placeholder }: { titulo: string; tabla: string; filas: Fila[]; alGuardar: () => void; placeholder: string }) {
  const [v, setV] = useState(""), a = useAccion(alGuardar);
  return (
    <Panel titulo={titulo}>
      <form className="flex gap-2 p-4" onSubmit={async (e) => { e.preventDefault(); if (await a.hacer(() => supabase().from(tabla).insert({ nombre: v.trim() }), "Agregado")) setV(""); }}>
        <input aria-label={placeholder} className="campo" placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} />
        <Boton type="submit" disabled={!v.trim() || a.ocupado}>Agregar</Boton>
      </form>
      {a.error && <div className="px-4 pb-4"><Aviso tono="deuda">{a.error}</Aviso></div>}
      <Lista tabla={tabla} filas={filas} alGuardar={alGuardar} />
    </Panel>
  );
}
function Lista({ tabla, filas, alGuardar }: { tabla: string; filas: Fila[]; alGuardar: () => void }) {
  const a = useAccion(alGuardar);
  return (
    <>
      {a.error && <div className="p-4"><Aviso tono="deuda">{a.error}</Aviso></div>}
      <ul className="divide-y divide-linea">{filas.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-1"><span className={x.activo ? "" : "text-tenue line-through"}>{x.nombre}</span>
          <button type="button" disabled={a.ocupado} className="min-h-11 shrink-0 text-sm font-semibold text-compra" onClick={() => a.hacer(() => supabase().from(tabla).update({ activo: !x.activo }).eq("id", x.id), x.activo ? "Desactivado" : "Activado")}>{x.activo ? "Desactivar" : "Activar"}</button></li>
      ))}</ul>
    </>
  );
}
function Usuario({ u, alGuardar }: { u: { id: string; rol: string; activo: boolean }; alGuardar: () => void }) {
  const a = useAccion(alGuardar);
  const poner = (c: object) => a.hacer(() => supabase().from("usuarios").update(c).eq("id", u.id), "Usuario actualizado");
  return (
    <div className="space-y-2">
      <Opciones nombre="Rol" valor={u.rol as "admin" | "operador"} opciones={[["operador", "Operador"], ["admin", "Administrador"]]} onCambio={(rol) => poner({ rol })} />
      <Boton tono={u.activo ? "peligro" : "pago"} className="w-full" disabled={a.ocupado} onClick={() => poner({ activo: !u.activo })}>{u.activo ? "Quitar acceso" : "Habilitar acceso"}</Boton>
      {a.error && <Aviso tono="deuda">{a.error}</Aviso>}
    </div>
  );
}
