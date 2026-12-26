"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { gs, num } from "@/lib/dinero";
import { mesCorto, nombreMes } from "@/lib/fechas";

export default function Grafico({ datos }: { datos: { mes: string; compras: number; gastos: number }[] }) {
  return (
    <div className="h-64 px-2 py-4 text-sm">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} barGap={2} margin={{ right: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--color-linea)" />
          <XAxis dataKey="mes" tickFormatter={mesCorto} tickLine={false} axisLine={false} />
          <YAxis width={54} tickFormatter={(v: number) => (v >= 1e6 ? String(Math.round(v / 1e5) / 10).replace(".", ",") + " M" : num(v))} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "var(--color-fondo)" }} formatter={(v) => gs(Number(v))} labelFormatter={(m) => nombreMes(String(m))} />
          <Legend iconType="circle" />
          <Bar dataKey="compras" name="Compras" fill="var(--color-compra)" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="gastos" name="Gastos del local" fill="var(--color-gasto)" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
