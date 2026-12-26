-- Pruebas de cálculo y seguridad. Corre en una base de prueba y no deja nada (rollback).
\set ON_ERROR_STOP 1
begin;
create temp table r (n serial, prueba text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create function pg_temp.ok(t text, b boolean) returns void language sql as $$ insert into r (prueba, ok) values (t, coalesce(b, false)) $$;
create function pg_temp.falla(t text, q text, esperado text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then perform pg_temp.ok(t, sqlerrm ilike '%' || esperado || '%'); return; end;
  perform pg_temp.ok(t, false);
end $$;
select set_config('u.admin', (select id::text from usuarios where rol = 'admin' limit 1), false),
       set_config('u.oper', (select id::text from usuarios where rol = 'operador' limit 1), false) \gset x_
select set_config('request.jwt.claims', json_build_object('sub', current_setting('u.admin'))::text, false) \gset x_
set local role authenticated;

-- Ejemplo de Carli: 50.000.000 Gs + 7.000 USD a 6.200
select guardar_dinero_carli('{"clave":"00000000-0000-0000-0000-000000000001","tipo":"utilizado","fecha":"2026-12-24","importe_gs":"50000000","importe_usd":"7000","cotizacion":"6200"}') as c1 \gset
select pg_temp.ok('Carli: utilizado = 93.400.000', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = 93400000);
select guardar_dinero_carli('{"clave":"00000000-0000-0000-0000-000000000009","tipo":"recibido","fecha":"2026-12-24","importe_gs":"100000000"}') \gset x_
select pg_temp.ok('Carli: lo recibido no genera deuda', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = 93400000);
select guardar_transferencia_carli('{"clave":"00000000-0000-0000-0000-000000000002","fecha":"2026-12-24","importe":"50000000","moneda":"PYG"}') \gset x_
select pg_temp.ok('Carli: saldo tras 50.000.000 = 43.400.000', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = 43400000);
select guardar_transferencia_carli('{"clave":"00000000-0000-0000-0000-000000000003","fecha":"2026-12-24","importe":"43400000","moneda":"PYG"}') as t2 \gset
select guardar_transferencia_carli('{"clave":"00000000-0000-0000-0000-000000000003","fecha":"2026-12-24","importe":"43400000","moneda":"PYG"}') as t2b \gset
select pg_temp.ok('Doble toque: no duplica la transferencia', :'t2' = :'t2b' and (select count(*) = 2 from transferencias_carli));
select pg_temp.ok('Carli: CUENTA SALDADA en cero', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = 0 and informe('2026-12-24','2026-12-24')->'carli'->>'estado' = 'CUENTA SALDADA');
select guardar_transferencia_carli('{"clave":"00000000-0000-0000-0000-000000000004","fecha":"2026-12-24","importe":"100","moneda":"USD","cotizacion":"6200"}') as t3 \gset
select pg_temp.ok('Carli: SALDO A FAVOR 620.000', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = -620000 and informe('2026-12-24','2026-12-24')->'carli'->>'estado' = 'SALDO A FAVOR');
select pg_temp.ok('Saldo a favor no resta de los compromisos', (informe('2026-12-24','2026-12-24')->>'compromisos')::numeric = 0);
select pg_temp.falla('Anular exige motivo', format('select anular_movimiento(''carli_transferencia'', %L, '''')', :'t3'), 'motivo');
select anular_movimiento('carli_transferencia', :'t3', 'prueba');
select pg_temp.ok('Anular devuelve el saldo y conserva el registro', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = 0 and exists (select 1 from transferencias_carli where id = :'t3'));

-- Crédito MZ retirado en noviembre y pagado en diciembre
select guardar_retiro('{"clave":"00000000-0000-0000-0000-000000000010","proveedor":"MZ","fecha":"2026-11-30","moneda":"USD","cotizacion":"6200","items":[{"marca":"Apple","modelo":"iPhone 18 Pro Max","capacidad":"256GB","color":"Burgundy","cantidad":"1","precio_unitario":"1500"}]}') as r1 \gset
select id as d1 from v_creditos where retiro_id = :'r1' \gset
select pg_temp.ok('Retiro 1.500 USD a 6.200 = 9.300.000 PENDIENTE', (select total_gs = 9300000 and estado = 'PENDIENTE' from v_creditos where id = :'d1'));
select guardar_pago_credito(format('{"clave":"00000000-0000-0000-0000-000000000011","detalle_id":"%s","fecha":"2026-12-01","importe":"3000000","moneda":"PYG"}', :'d1')::jsonb) as p1 \gset
select pg_temp.ok('Pago parcial: saldo 6.300.000', (select saldo_gs = 6300000 and estado = 'PAGADO PARCIALMENTE' from v_creditos where id = :'d1'));
select pg_temp.falla('No deja pagar de más', format('select guardar_pago_credito(''{"clave":"00000000-0000-0000-0000-000000000012","detalle_id":"%s","fecha":"2026-12-02","importe":"6300001","moneda":"PYG"}'')', :'d1'), 'supera');
select pg_temp.falla('No deja anular un retiro con pagos', format('select anular_movimiento(''retiro'', %L, ''x'')', :'r1'), 'pagos');
select pg_temp.falla('No deja pagar antes de retirar', format('select guardar_pago_credito(''{"clave":"00000000-0000-0000-0000-000000000012","detalle_id":"%s","fecha":"2026-11-02","importe":"1","moneda":"PYG"}'')', :'d1'), 'anterior');
select guardar_pago_credito(format('{"clave":"00000000-0000-0000-0000-000000000013","detalle_id":"%s","fecha":"2026-12-02","importe":"1016.13","moneda":"USD","cotizacion":"6500"}', :'d1')::jsonb) as p2 \gset
select pg_temp.ok('Pago final en USD con otra cotización: PAGADO, saldo 0', (select saldo_gs = 0 and estado = 'PAGADO' from v_creditos where id = :'d1'));
select pg_temp.ok('Se guarda lo desembolsado real a 6.500', (select total_gs = 6604845 and aplicado_gs = 6300000 from pagos_credito where id = :'p2'));
select pg_temp.falla('No deja pagar algo ya pagado', format('select guardar_pago_credito(''{"clave":"00000000-0000-0000-0000-000000000014","detalle_id":"%s","fecha":"2026-12-02","importe":"1","moneda":"PYG"}'')', :'d1'), 'ya está pagado');
select pg_temp.ok('Repetir el pago final no da error ni duplica', guardar_pago_credito(format('{"clave":"00000000-0000-0000-0000-000000000013","detalle_id":"%s","fecha":"2026-12-02","importe":"1016.13","moneda":"USD","cotizacion":"6500"}', :'d1')::jsonb) = :'p2');
select informe('2026-11-01','2026-11-30')->'creditos' as nov, informe('2026-12-01','2026-12-24')->'creditos' as dic \gset
select pg_temp.ok('Noviembre: retiro 9.300.000, pago 0, saldo 9.300.000', (:'nov'::jsonb->'MZ'->>'retirado')::numeric = 9300000 and (:'nov'::jsonb->'MZ'->>'pagado')::numeric = 0 and (:'nov'::jsonb->'MZ'->>'saldo')::numeric = 9300000);
select pg_temp.ok('Diciembre: retiro 0, pago 9.300.000, saldo 0', (:'dic'::jsonb->'MZ'->>'retirado')::numeric = 0 and (:'dic'::jsonb->'MZ'->>'pagado')::numeric = 9300000 and (:'dic'::jsonb->'MZ'->>'saldo')::numeric = 0);
select pg_temp.ok('HH no se mezcla con MZ', (:'dic'::jsonb->'HH'->>'pagado')::numeric = 0 and (:'nov'::jsonb->'HH'->>'retirado')::numeric = 0);
select pg_temp.ok('El retiro pagado sigue en el historial', exists (select 1 from v_movimientos where id = :'d1' and estado = 'PAGADO'));
select pg_temp.falla('Con pagos no deja cambiar la cotización del retiro', format('select guardar_retiro(''{"id":"%s","proveedor":"MZ","fecha":"2026-11-30","moneda":"USD","cotizacion":"7000","items":[{"id":"%s","modelo":"x","cantidad":"1","precio_unitario":"1500"}]}'')', :'r1', :'d1'), 'anulá los pagos');

-- Compras
select guardar_compra('{"clave":"00000000-0000-0000-0000-000000000020","proveedor":"MESTRE","fecha":"2026-12-24","moneda":"USD","cotizacion":"6200","items":[{"producto":"iPhone 18 Pro 256GB Burgundy","cantidad":"1","precio_unitario":"1300"},{"producto":"AirPods","cantidad":"3","precio_unitario":"99.99"}]}') as k1 \gset
select guardar_compra('{"clave":"00000000-0000-0000-0000-000000000021","proveedor":" mestre ","fecha":"2026-12-23","moneda":"PYG","items":[{"producto":"Cable","cantidad":"2","precio_unitario":"50000"}]}') as k2 \gset
select pg_temp.ok('Compra: 1.599,97 USD = 9.919.814 Gs', (select total_original = 1599.97 and total_gs = 9919814 from compras where id = :'k1'));
select pg_temp.ok('Compra: total = suma de renglones', (select c.total_gs = sum(d.total_gs) from compras c join detalle_compras d on d.compra_id = c.id where c.id = :'k1' group by c.total_gs));
select pg_temp.ok('Mismo proveedor aunque cambie mayúsculas', (select count(*) = 1 from proveedores where nombre ilike '%mestre%'));
select pg_temp.ok('Los días no se mezclan', (informe('2026-12-24','2026-12-24')->'compras'->>'unidades')::int = 4 and (informe('2026-12-23','2026-12-23')->'compras'->>'total_gs')::numeric = 100000);
select pg_temp.ok('Las compras no tocan a Carli', (informe('2026-12-24','2026-12-24')->'carli'->>'saldo')::numeric = 0);
select pg_temp.falla('USD sin cotización: no la inventa', 'select guardar_compra(''{"clave":"00000000-0000-0000-0000-000000000022","proveedor":"A","fecha":"2026-12-24","moneda":"USD","items":[{"producto":"x","cantidad":"1","precio_unitario":"1"}]}'')', 'cotización');
select pg_temp.falla('No acepta fecha futura', format('select guardar_gasto(''{"clave":"00000000-0000-0000-0000-000000000023","fecha":"%s","categoria_id":"%s","importe":"1","moneda":"PYG"}'')', hoy() + 1, (select id from categorias_gastos limit 1)), 'posterior a hoy');

-- Balance sin doble conteo
select guardar_retiro('{"clave":"00000000-0000-0000-0000-000000000030","proveedor":"HH","fecha":"2026-12-24","moneda":"PYG","incluido_en_compras":true,"items":[{"modelo":"A","cantidad":"2","precio_unitario":"1000000"}]}') \gset x_
select guardar_retiro('{"clave":"00000000-0000-0000-0000-000000000031","proveedor":"HH","fecha":"2026-12-24","moneda":"PYG","items":[{"modelo":"B","cantidad":"1","precio_unitario":"500000"}]}') \gset x_
select pg_temp.ok('Mercadería = compras + solo retiros no cargados en compras', (informe('2026-12-24','2026-12-24')->>'mercaderia_total')::numeric = 9919814 + 500000);
select pg_temp.ok('Compromisos = deuda HH 2.500.000', (informe('2026-12-24','2026-12-24')->>'compromisos')::numeric = 2500000);

-- Gastos
select guardar_gasto(format('{"clave":"00000000-0000-0000-0000-000000000040","fecha":"2026-12-24","categoria_id":"%s","importe":"350","moneda":"USD","cotizacion":"6200"}', (select id from categorias_gastos where nombre = 'Alquiler'))::jsonb) as g1 \gset
select pg_temp.ok('Alquiler 350 USD = 2.170.000', (select total_gs = 2170000 from gastos_local where id = :'g1'));
insert into cotizaciones (valor) values (7500);
select pg_temp.ok('Una cotización nueva no cambia lo anterior', (select total_gs = 2170000 from gastos_local where id = :'g1') and (select total_gs = 9919814 from compras where id = :'k1'));

-- Cierre y correcciones
select cerrar_dia('2026-12-24') as z1 \gset
select datos as foto from cierres_diarios where id = :'z1' \gset
select set_config('app.motivo', '', true) \gset x_
select pg_temp.falla('Día cerrado: pide motivo', format('select guardar_gasto(''{"id":"%s","fecha":"2026-12-24","categoria_id":"%s","importe":"400","moneda":"USD","cotizacion":"6200"}'')', :'g1', (select id from categorias_gastos where nombre = 'Alquiler')), 'DIA_CERRADO');
select guardar_gasto(format('{"id":"%s","motivo":"precio corregido","fecha":"2026-12-24","categoria_id":"%s","importe":"400","moneda":"USD","cotizacion":"6200"}', :'g1', (select id from categorias_gastos where nombre = 'Alquiler'))::jsonb) \gset x_
select pg_temp.ok('Corrección guardada con antes, después y motivo', exists (select 1 from historial_modificaciones where registro_id = :'g1' and antes->>'importe' = '350.00' and despues->>'importe' = '400.00' and motivo = 'precio corregido'));
select pg_temp.ok('La foto del cierre no cambia', (select datos = :'foto'::jsonb from cierres_diarios where id = :'z1') and (informe('2026-12-24','2026-12-24') <> :'foto'::jsonb));
select cerrar_dia('2026-12-24') \gset x_
select pg_temp.ok('Volver a cerrar crea versión 2 y conserva la 1', (select count(*) = 2 from cierres_diarios where fecha = '2026-12-24'));

-- Seguridad
select pg_temp.falla('No se puede escribir directo en la tabla', 'update compras set total_gs = 1', 'permission denied');
select pg_temp.falla('No se puede borrar', 'delete from gastos_local', 'permission denied');
select pg_temp.falla('No se puede alterar el historial', 'delete from historial_modificaciones', 'permission denied');
select pg_temp.falla('Queda siempre un admin', 'update usuarios set activo = false where rol = ''admin''', 'administrador');
select set_config('request.jwt.claims', json_build_object('sub', current_setting('u.oper'))::text, false) \gset x_
select pg_temp.ok('Usuario no habilitado: no ve nada', (select count(*) = 0 from compras) and (select count(*) = 0 from v_movimientos) and (select count(*) = 0 from storage.objects));
select pg_temp.falla('Usuario no habilitado: no puede cargar', 'select guardar_compra(''{"fecha":"2026-12-24"}'')', 'no está habilitado');
update usuarios set activo = true, rol = 'admin';
select pg_temp.ok('Usuario no habilitado: no puede habilitarse solo', (select not activo from usuarios where id = auth.uid()));
set local role anon;
select pg_temp.falla('Sin sesión: tablas cerradas', 'select * from compras', 'permission denied');
select pg_temp.falla('Sin sesión: funciones cerradas', 'select panel()', 'permission denied');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', current_setting('u.admin'))::text, false) \gset x_
set local role authenticated; update usuarios set activo = true where rol = 'operador';
select set_config('request.jwt.claims', json_build_object('sub', current_setting('u.oper'))::text, false) \gset x_
select pg_temp.falla('Operador no corrige días cerrados', format('select anular_movimiento(''gasto'', %L, ''x'')', :'g1'), 'administrador');
reset role;
select n, case when ok then 'OK' else '>>> FALLA' end as resultado, prueba from r order by n;
select count(*) filter (where ok) as pasaron, count(*) filter (where not ok) as fallaron from r;
rollback;
