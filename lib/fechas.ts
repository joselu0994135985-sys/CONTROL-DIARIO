const ZONA = "America/Asuncion";
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Todas las fechas se manejan como texto AAAA-MM-DD, en hora de Paraguay. */
export const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());

const utc = (f: string) => new Date(f + "T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function sumarDias(f: string, n: number) {
  const d = utc(f);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export function sumarMeses(f: string, n: number) {
  const d = utc(f.slice(0, 7) + "-01");
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
}
export const inicioMes = (f: string) => f.slice(0, 7) + "-01";
export const finMes = (f: string) => sumarDias(sumarMeses(f, 1), -1);
export const inicioSemana = (f: string) => sumarDias(f, -((utc(f).getUTCDay() + 6) % 7));
export const diaSemana = (f: string) => (utc(f).getUTCDay() + 6) % 7;

export const corta = (f: string) => f.slice(8, 10) + "/" + f.slice(5, 7) + "/" + f.slice(0, 4);
export const nombreMes = (f: string) => MESES[Number(f.slice(5, 7)) - 1] + " " + f.slice(0, 4);
export const mesCorto = (f: string) => MESES[Number(f.slice(5, 7)) - 1].slice(0, 3);
export const MESES_LISTA = MESES;
export function larga(f: string) {
  const d = utc(f);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}
export const fechaHora = (t: string) =>
  new Intl.DateTimeFormat("es-PY", { timeZone: ZONA, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t));
