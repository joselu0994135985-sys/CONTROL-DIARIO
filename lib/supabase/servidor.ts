import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Cliente con la sesión del usuario: respeta RLS igual que el navegador. */
export async function supabaseServidor() {
  const galletas = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!, {
    cookies: {
      getAll: () => galletas.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => galletas.set(name, value, options));
        } catch {
          // En componentes de servidor no se pueden escribir; lo hace proxy.ts.
        }
      },
    },
  });
}
