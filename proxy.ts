import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Sin sesión no se entra a ninguna pantalla. También renueva la sesión. */
export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_KEY;
  if (!url || !clave) {
    return new NextResponse("Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_KEY. Mirá el archivo LEEME.md.", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const sb = createServerClient(url, clave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await sb.auth.getUser();
  const enLogin = request.nextUrl.pathname === "/login";

  if (!data.user && !enLogin) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Tu sesión venció. Volvé a ingresar." }, { status: 401 });
    }
    return redirigir(request, "/login", respuesta);
  }
  if (data.user && enLogin) return redirigir(request, "/", respuesta);
  return respuesta;
}

function redirigir(request: NextRequest, a: string, base: NextResponse) {
  const r = NextResponse.redirect(new URL(a, request.url));
  base.cookies.getAll().forEach((c) => r.cookies.set(c));
  return r;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icono|apple-icon|manifest.webmanifest|sw.js|sin-conexion.html|favicon.ico).*)"],
};
