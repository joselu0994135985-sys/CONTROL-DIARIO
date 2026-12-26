-- =====================================================================
-- 0003 · SEGURIDAD
-- Sin sesión no se ve nada. Con sesión, solo usuarios habilitados.
-- Los movimientos se leen con RLS y se graban únicamente con las funciones.
-- =====================================================================

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename in (
    'usuarios','proveedores','proveedores_credito','bancos','cuentas_bancarias','categorias_gastos','cotizaciones',
    'configuraciones','compras','detalle_compras','facturas','movimientos_carli','transferencias_carli','retiros_credito',
    'detalle_retiros_credito','pagos_credito','comprobantes_credito','gastos_local','comprobantes','cierres_diarios',
    'cierres_mensuales','historial_modificaciones')
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    if t <> 'usuarios' then
      execute format('create policy leer on public.%I for select to authenticated using ((select public.es_activo()))', t);
    end if;
  end loop;
end $$;

revoke all on public.v_creditos, public.v_pagos, public.v_movimientos, public.v_archivos from anon, authenticated;
grant select on public.v_creditos, public.v_pagos, public.v_movimientos, public.v_archivos to authenticated;

-- Cada usuario puede ver su propia ficha (para saber si está habilitado).
create policy leer on public.usuarios for select to authenticated
  using (id = (select auth.uid()) or (select public.es_activo()));
grant update (nombre, rol, activo) on public.usuarios to authenticated;
create policy administrar on public.usuarios for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- Catálogos: se agregan y se desactivan, no se borran.
do $$
declare t text;
begin
  foreach t in array array['proveedores','bancos','cuentas_bancarias','categorias_gastos'] loop
    execute format('grant insert, update on public.%I to authenticated', t);
    execute format('create policy agregar on public.%I for insert to authenticated with check ((select public.es_activo()))', t);
    execute format('create policy editar on public.%I for update to authenticated using ((select public.es_activo())) with check ((select public.es_activo()))', t);
  end loop;
end $$;
grant insert (fecha, valor) on public.cotizaciones to authenticated;
create policy agregar on public.cotizaciones for insert to authenticated with check ((select public.es_activo()));
grant insert, update on public.configuraciones to authenticated;
create policy agregar on public.configuraciones for insert to authenticated with check ((select public.es_admin()));
create policy editar on public.configuraciones for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));

-- Funciones: nadie sin sesión; las internas, ni siquiera con sesión.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('hoy','es_activo','es_admin','_iniciar','_texto','_numero','_cotizacion',
             'guardar_compra','guardar_dinero_carli','guardar_transferencia_carli','guardar_retiro','guardar_pago_credito',
             'guardar_gasto','anular_movimiento','informe','panel','serie_mensual','cerrar_dia','cerrar_mes',
             'tg_usuario_nuevo','tg_queda_un_admin','tg_auditar','tg_control_fecha')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.firma);
    if f.proname !~ '^(_|tg_)' then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

-- Archivos: bucket privado, solo imágenes y PDF, sin permiso de borrar ni reemplazar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 15728640, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "comprobantes: ver" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and (select public.es_activo()));
create policy "comprobantes: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (select public.es_activo()));
