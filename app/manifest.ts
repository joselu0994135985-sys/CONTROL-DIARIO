import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const nombre = process.env.NEXT_PUBLIC_APP_NAME || "Control Financiero";
  return {
    name: nombre, short_name: nombre.length > 12 ? "Control" : nombre, lang: "es-PY", start_url: "/", scope: "/", display: "standalone",
    background_color: "#edf0f3", theme_color: "#edf0f3",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
