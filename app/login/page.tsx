"use client";
import { useState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui";
import { supabase } from "@/lib/supabase/cliente";

export default function Login() {
  const [email, setEmail] = useState(""), [clave, setClave] = useState("");
  const [error, setError] = useState(""), [entrando, setEntrando] = useState(false);
  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEntrando(true); setError("");
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: clave }).catch(() => ({ error: { message: "red" } }));
    if (!error) { window.location.href = "/"; return; }
    setError(/invalid/i.test(error.message) ? "El correo o la contraseña no coinciden." : /fetch|red|network|load/i.test(error.message) ? "No hay conexión. Probá de nuevo." : error.message);
    setEntrando(false);
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 p-6">
      <h1 className="text-3xl font-bold tracking-tight">{process.env.NEXT_PUBLIC_APP_NAME || "Control Financiero"}</h1>
      <form onSubmit={entrar} className="space-y-4">
        <Campo nombre="Correo"><input className="campo" type="email" autoComplete="username" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
        <Campo nombre="Contraseña"><input className="campo" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} /></Campo>
        {error && <Aviso tono="deuda">{error}</Aviso>}
        <Boton type="submit" className="w-full" disabled={entrando}>{entrando ? "Ingresando…" : "Ingresar"}</Boton>
      </form>
      <p className="text-sm text-tenue">Es una app privada. Los usuarios los crea el administrador.</p>
    </main>
  );
}
