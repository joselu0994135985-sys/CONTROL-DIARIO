// npm run probar
import assert from "node:assert/strict";
import { aGs, gs, leerCampo, mostrarCampo, usd } from "../lib/dinero.ts";

/** Simula teclear letra por letra con el campo formateándose solo. */
const teclear = (t: string, d: number) => [...t].reduce((v, c) => { const m = mostrarCampo(v); return leerCampo(m + c, m, d); }, "");
assert.equal(teclear("1300", 2), "1300");
assert.equal(teclear("1300,5", 2), "1300.5");
assert.equal(teclear("1016.13", 2), "1016.13"); // punto del teclado como decimal
assert.equal(teclear("99.99", 2), "99.99");
assert.equal(teclear("50000000", 0), "50000000");
assert.equal(leerCampo("1.300", "", 2), "1300"); // pegado: el punto separa miles
assert.equal(leerCampo("1300.50", "", 2), "1300.50");
assert.equal(leerCampo("1.300,50", "", 2), "1300.50");
assert.equal(leerCampo("1,300.50", "", 2), "1300.50");
assert.equal(leerCampo("Gs. 9.300.000", "", 0), "9300000");
assert.equal(leerCampo("1.30", "1.300", 2), "130"); // borrar un dígito
assert.equal(mostrarCampo("9300000"), "9.300.000");
assert.equal(gs(9300000), "Gs. 9.300.000");
assert.equal(gs(-5000), "Gs. −5.000");
assert.equal(usd(1599.97), "USD 1.599,97");
assert.equal(usd(1300), "USD 1.300");
assert.equal(aGs("7000", "USD", "6200")!.toString(), "43400000");
assert.equal(aGs("0.1", "USD", "6205")!.toString(), "621"); // 620,5 redondea hacia arriba, igual que la base
assert.equal(aGs("100", "USD", ""), null);
console.log("Importes: todo bien");
