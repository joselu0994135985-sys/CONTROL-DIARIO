"use client";
import { dec, gs, num, usd } from "./dinero";
import { corta, fechaHora } from "./fechas";

type Tipo = "texto" | "fecha" | "gs" | "usd" | "num";
export type Columna = { t: string; tipo?: Tipo; ancho?: number };
export type Celda = string | number | null | undefined;
export type Seccion = { titulo: string; columnas: Columna[]; filas: Celda[][]; total?: Celda[]; fuertes?: number[] };
export type Reporte = { titulo: string; periodo: string; archivo: string; secciones: Seccion[] };

const MARCA = process.env.NEXT_PUBLIC_APP_NAME || "Control Financiero";
const TINTA = "15233B", SUAVE = "EDF0F3";
const esNum = (t?: Tipo) => t === "gs" || t === "usd" || t === "num";
const fmt = (v: Celda, t?: Tipo) =>
  v === null || v === undefined || v === "" ? "" : typeof v === "string" && t !== "fecha" ? v : t === "gs" ? gs(v) : t === "usd" ? usd(v) : t === "num" ? num(v) : t === "fecha" && /^\d{4}-/.test(String(v)) ? corta(String(v)) : String(v);

export async function aExcel(r: Reporte): Promise<File> {
  const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js"); // versión para navegador
  const wb = new ExcelJS.Workbook();
  wb.creator = MARCA;
  const usados = new Set<string>();
  for (const s of r.secciones) {
    let hoja = s.titulo.replace(/[\\/*?:[\]]/g, " ").slice(0, 31);
    while (usados.has(hoja.toLowerCase())) hoja = hoja.slice(0, 28) + " " + (usados.size + 1);
    usados.add(hoja.toLowerCase());
    const ws = wb.addWorksheet(hoja, { views: [{ state: "frozen", ySplit: 4 }], pageSetup: { orientation: s.columnas.length > 6 ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
    ws.getCell("A1").value = `${r.titulo}: ${s.titulo}`;
    ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF" + TINTA } };
    ws.getCell("A2").value = `${r.periodo}. Generado el ${fechaHora(new Date().toISOString())}`;
    ws.getCell("A2").font = { color: { argb: "FF5A6779" } };
    const cab = ws.getRow(4);
    s.columnas.forEach((c, i) => {
      const x = cab.getCell(i + 1);
      x.value = c.t;
      x.font = { bold: true, color: { argb: "FFFFFFFF" } };
      x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + TINTA } };
      x.alignment = { horizontal: esNum(c.tipo) ? "right" : "left", vertical: "middle", wrapText: true };
      ws.getColumn(i + 1).width = c.ancho ?? (esNum(c.tipo) ? 18 : c.tipo === "fecha" ? 13 : 28);
    });
    const poner = (fila: Celda[], n: number, fuerte: boolean) => {
      const row = ws.getRow(n);
      s.columnas.forEach((c, i) => {
        const v = fila[i], x = row.getCell(i + 1);
        if (typeof v === "number" && esNum(c.tipo)) { x.value = v; x.numFmt = c.tipo === "usd" ? '"USD" #,##0.00' : "#,##0"; }
        else if (c.tipo === "fecha" && v && /^\d{4}-\d\d-\d\d$/.test(String(v))) { x.value = new Date(v + "T00:00:00Z"); x.numFmt = "dd/mm/yyyy"; x.alignment = { horizontal: "left" }; }
        else x.value = v ?? null;
        if (fuerte) { x.font = { bold: true }; x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + SUAVE } }; }
        x.border = { bottom: { style: "hair", color: { argb: "FFB9C3CF" } } };
      });
    };
    s.filas.forEach((f, i) => poner(f, 5 + i, !!s.fuertes?.includes(i)));
    if (s.total) poner(s.total, 5 + s.filas.length, true);
  }
  const b = await wb.xlsx.writeBuffer();
  return new File([b], r.archivo + ".xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function aPdf(r: Reporte): Promise<File> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const ancho = r.secciones.some((s) => s.columnas.length > 6);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: ancho ? "landscape" : "portrait" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  // Las fuentes estándar de PDF no tienen el signo menos tipográfico ni la flecha.
  const l = (t: string) => t.replace(/−/g, "-").replace(/→/g, "->");
  doc.setFont("helvetica", "bold").setFontSize(18).setTextColor("#" + TINTA).text(l(r.titulo), 14, 18);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor("#5A6779").text(l(r.periodo), 14, 24);
  let y = 31;
  for (const s of r.secciones) {
    if (y > H - 35) { doc.addPage(); y = 18; }
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor("#" + TINTA).text(l(s.titulo), 14, y);
    autoTable(doc, {
      startY: y + 2.5, margin: { left: 14, right: 14, top: 16, bottom: 16 }, theme: "plain",
      head: [s.columnas.map((c) => c.t)],
      body: s.filas.length ? s.filas.map((f) => s.columnas.map((c, i) => l(fmt(f[i], c.tipo)))) : [["Sin registros en el período"]],
      foot: s.total && s.filas.length ? [s.columnas.map((c, i) => l(fmt(s.total![i], c.tipo)))] : undefined,
      showFoot: "lastPage",
      styles: { font: "helvetica", fontSize: ancho ? 8 : 9, cellPadding: 1.8, textColor: "#" + TINTA, lineColor: "#D9DFE6", lineWidth: { bottom: 0.1 } },
      headStyles: { fillColor: "#" + TINTA, textColor: "#FFFFFF", fontStyle: "bold" },
      footStyles: { fillColor: "#" + SUAVE, fontStyle: "bold" },
      columnStyles: Object.fromEntries(s.columnas.map((c, i) => [i, { halign: esNum(c.tipo) ? "right" : "left", ...(esNum(c.tipo) || c.tipo === "fecha" ? { cellWidth: "wrap" as const } : {}) }])),
      didParseCell: (d) => {
        if (esNum(s.columnas[d.column.index]?.tipo)) d.cell.styles.halign = "right";
        if (d.section === "body" && s.fuertes?.includes(d.row.index)) { d.cell.styles.fontStyle = "bold"; d.cell.styles.fillColor = "#" + SUAVE; }
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 11;
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i).setFont("helvetica", "normal").setFontSize(8).setTextColor("#5A6779");
    doc.text(`${MARCA}. Generado el ${fechaHora(new Date().toISOString())}`, 14, H - 8);
    doc.text(`Página ${i} de ${n}`, W - 14, H - 8, { align: "right" });
  }
  return new File([doc.output("blob")], r.archivo + ".pdf", { type: "application/pdf" });
}

export const sumar = (l: Celda[]) => l.reduce<number>((a, v) => dec(a).plus(dec(v)).toNumber(), 0);
