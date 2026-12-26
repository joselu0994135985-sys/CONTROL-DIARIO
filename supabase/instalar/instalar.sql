-- INSTALADOR COMPLETO. Pegalo una sola vez en el editor SQL de un proyecto NUEVO de Supabase.
-- Si algo falla no queda nada a medias: se ejecuta en una sola transacción.
begin;
-- =====================================================================
-- 0001 · ESQUEMA
-- Moneda principal: guaraní (PYG). Secundaria: dólar (USD).
-- Todos los importes usan NUMERIC (decimal exacto), nunca punto flotante.
-- =====================================================================

create type public.moneda as enum ('PYG', 'USD');
create type public.tipo_carli as enum ('recibido', 'utilizado');

-- Fecha de hoy en Paraguay (el servidor de Supabase trabaja en UTC).
create function public.hoy() returns date
language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Asuncion')::date $$;

-- ---------- Usuarios ----------
create table public.usuarios (
  id          uuid primary key references auth.users (id) on delete restrict,
  email       text not null,
  nombre      text not null default '',
  rol         text not null default 'operador' check (rol in ('admin', 'operador')),
  activo      boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- Catálogos ----------
create table public.proveedores (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (btrim(nombre) <> ''),
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index proveedores_nombre_uq on public.proveedores (lower(btrim(nombre)));

create table public.proveedores_credito (
  id          uuid primary key default gen_random_uuid(),
  codigo      text not null unique check (codigo in ('HH', 'MZ')),
  nombre      text not null
);

create table public.bancos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (btrim(nombre) <> ''),
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index bancos_nombre_uq on public.bancos (lower(btrim(nombre)));

create table public.cuentas_bancarias (
  id          uuid primary key default gen_random_uuid(),
  banco_id    uuid not null references public.bancos (id),
  numero      text not null check (btrim(numero) <> ''),
  titular     text not null check (btrim(titular) <> ''),
  moneda      public.moneda not null default 'PYG',
  activo      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (banco_id, numero)
);

create table public.categorias_gastos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (btrim(nombre) <> ''),
  orden       int not null default 100,
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index categorias_nombre_uq on public.categorias_gastos (lower(btrim(nombre)));

-- Cada cotización cargada queda guardada; nunca se modifica una anterior.
create table public.cotizaciones (
  id          uuid primary key default gen_random_uuid(),
  fecha       date not null default public.hoy(),
  valor       numeric(12, 2) not null check (valor > 0),
  created_by  uuid references public.usuarios (id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index cotizaciones_fecha_ix on public.cotizaciones (fecha desc, created_at desc);

create table public.configuraciones (
  clave       text primary key,
  valor       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- ---------- Módulo 1 · Compras ----------
create table public.compras (
  id              uuid primary key default gen_random_uuid(),
  clave           uuid not null unique,              -- evita registros duplicados
  proveedor_id    uuid not null references public.proveedores (id),
  fecha           date not null,
  moneda          public.moneda not null,
  cotizacion      numeric(12, 2) check (cotizacion > 0),
  total_original  numeric(18, 2) not null default 0,
  total_gs        numeric(18, 0) not null default 0,
  numero_factura  text,
  origen          text not null default 'manual' check (origen in ('manual', 'escaneo')),
  observaciones   text,
  anulado_at      timestamptz,
  created_by      uuid not null references public.usuarios (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (moneda = 'PYG' or cotizacion is not null)
);
create index compras_fecha_ix on public.compras (fecha);
create index compras_proveedor_ix on public.compras (proveedor_id);

create table public.detalle_compras (
  id              uuid primary key default gen_random_uuid(),
  compra_id       uuid not null references public.compras (id) on delete restrict,
  linea           int not null,
  producto        text not null check (btrim(producto) <> ''),
  marca           text,
  modelo          text,
  capacidad       text,
  color           text,
  cantidad        int not null check (cantidad > 0),
  precio_unitario numeric(18, 2) not null check (precio_unitario >= 0),
  total_original  numeric(18, 2) generated always as (cantidad * precio_unitario) stored,
  total_gs        numeric(18, 0) not null
);
create index detalle_compras_compra_ix on public.detalle_compras (compra_id);

create table public.facturas (
  id          uuid primary key default gen_random_uuid(),
  compra_id   uuid not null references public.compras (id),
  ruta        text not null unique,
  nombre      text not null,
  mime        text not null,
  datos_ia    jsonb,                                 -- lo que leyó la IA, sin correcciones
  created_by  uuid not null references public.usuarios (id),
  created_at  timestamptz not null default now()
);
create index facturas_compra_ix on public.facturas (compra_id);

-- ---------- Módulo 2 · Carli ----------
create table public.movimientos_carli (
  id            uuid primary key default gen_random_uuid(),
  clave         uuid not null unique,
  tipo          public.tipo_carli not null,          -- solo 'utilizado' genera deuda
  fecha         date not null,
  importe_gs    numeric(18, 0) not null default 0 check (importe_gs >= 0),
  importe_usd   numeric(18, 2) not null default 0 check (importe_usd >= 0),
  cotizacion    numeric(12, 2) check (cotizacion > 0),
  total_gs      numeric(18, 0) generated always as
                (importe_gs + round(importe_usd * coalesce(cotizacion, 0), 0)) stored,
  observaciones text,
  anulado_at    timestamptz,
  created_by    uuid not null references public.usuarios (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (importe_gs + importe_usd > 0),
  check (importe_usd = 0 or cotizacion is not null)
);
create index movimientos_carli_fecha_ix on public.movimientos_carli (fecha);

create table public.transferencias_carli (
  id                uuid primary key default gen_random_uuid(),
  clave             uuid not null unique,
  fecha             date not null,
  importe           numeric(18, 2) not null check (importe > 0),
  moneda            public.moneda not null,
  cotizacion        numeric(12, 2) check (cotizacion > 0),
  total_gs          numeric(18, 0) generated always as
                    (case when moneda = 'USD' then round(importe * cotizacion, 0) else round(importe, 0) end) stored,
  banco_origen_id   uuid references public.bancos (id),
  banco_destino_id  uuid references public.bancos (id),
  cuenta_destino_id uuid references public.cuentas_bancarias (id),
  cuenta_destino    text,                            -- copia al momento de transferir
  titular           text,
  referencia        text,
  observaciones     text,
  anulado_at        timestamptz,
  created_by        uuid not null references public.usuarios (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (moneda = 'PYG' or cotizacion is not null)
);
create index transferencias_carli_fecha_ix on public.transferencias_carli (fecha);

-- ---------- Módulo 3 · Créditos HH / MZ ----------
create table public.retiros_credito (
  id                    uuid primary key default gen_random_uuid(),
  clave                 uuid not null unique,
  proveedor_credito_id  uuid not null references public.proveedores_credito (id),
  fecha                 date not null,
  moneda                public.moneda not null,
  cotizacion            numeric(12, 2) check (cotizacion > 0),
  total_original        numeric(18, 2) not null default 0,
  total_gs              numeric(18, 0) not null default 0,
  -- true = esta mercadería también se cargó en Compras; el balance no la suma otra vez
  incluido_en_compras   boolean not null default false,
  observaciones         text,
  anulado_at            timestamptz,
  created_by            uuid not null references public.usuarios (id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (moneda = 'PYG' or cotizacion is not null)
);
create index retiros_fecha_ix on public.retiros_credito (proveedor_credito_id, fecha);

create table public.detalle_retiros_credito (
  id              uuid primary key default gen_random_uuid(),
  retiro_id       uuid not null references public.retiros_credito (id) on delete restrict,
  linea           int not null,
  marca           text,
  modelo          text not null check (btrim(modelo) <> ''),
  capacidad       text,
  color           text,
  cantidad        int not null check (cantidad > 0),
  precio_unitario numeric(18, 2) not null check (precio_unitario > 0),
  total_original  numeric(18, 2) generated always as (cantidad * precio_unitario) stored,
  total_gs        numeric(18, 0) not null
);
create index detalle_retiros_ix on public.detalle_retiros_credito (retiro_id);

create table public.pagos_credito (
  id            uuid primary key default gen_random_uuid(),
  clave         uuid not null unique,
  detalle_id    uuid not null references public.detalle_retiros_credito (id),
  fecha         date not null,
  importe       numeric(18, 2) not null check (importe > 0),
  moneda        public.moneda not null,
  cotizacion    numeric(12, 2) check (cotizacion > 0),
  -- lo que salió realmente de la caja, a la cotización del día del pago
  total_gs      numeric(18, 0) generated always as
                (case when moneda = 'USD' then round(importe * cotizacion, 0) else round(importe, 0) end) stored,
  -- lo que se descuenta de la deuda (la deuda queda fija a la cotización del retiro)
  aplicado_gs   numeric(18, 0) not null check (aplicado_gs > 0),
  banco_id      uuid references public.bancos (id),
  observaciones text,
  anulado_at    timestamptz,
  created_by    uuid not null references public.usuarios (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (moneda = 'PYG' or cotizacion is not null)
);
create index pagos_detalle_ix on public.pagos_credito (detalle_id);
create index pagos_fecha_ix on public.pagos_credito (fecha);

create table public.comprobantes_credito (
  id          uuid primary key default gen_random_uuid(),
  retiro_id   uuid references public.retiros_credito (id),
  pago_id     uuid references public.pagos_credito (id),
  ruta        text not null unique,
  nombre      text not null,
  mime        text not null,
  created_by  uuid not null references public.usuarios (id),
  created_at  timestamptz not null default now(),
  check (num_nonnulls(retiro_id, pago_id) = 1)
);
create index comprobantes_credito_retiro_ix on public.comprobantes_credito (retiro_id);
create index comprobantes_credito_pago_ix on public.comprobantes_credito (pago_id);

-- ---------- Módulo 4 · Gastos del local ----------
create table public.gastos_local (
  id            uuid primary key default gen_random_uuid(),
  clave         uuid not null unique,
  fecha         date not null,
  categoria_id  uuid not null references public.categorias_gastos (id),
  descripcion   text,
  importe       numeric(18, 2) not null check (importe > 0),
  moneda        public.moneda not null,
  cotizacion    numeric(12, 2) check (cotizacion > 0),
  total_gs      numeric(18, 0) generated always as
                (case when moneda = 'USD' then round(importe * cotizacion, 0) else round(importe, 0) end) stored,
  observaciones text,
  anulado_at    timestamptz,
  created_by    uuid not null references public.usuarios (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (moneda = 'PYG' or cotizacion is not null)
);
create index gastos_fecha_ix on public.gastos_local (fecha);

-- Comprobantes de Carli y de gastos
create table public.comprobantes (
  id                     uuid primary key default gen_random_uuid(),
  movimiento_carli_id    uuid references public.movimientos_carli (id),
  transferencia_carli_id uuid references public.transferencias_carli (id),
  gasto_id               uuid references public.gastos_local (id),
  ruta                   text not null unique,
  nombre                 text not null,
  mime                   text not null,
  created_by             uuid not null references public.usuarios (id),
  created_at             timestamptz not null default now(),
  check (num_nonnulls(movimiento_carli_id, transferencia_carli_id, gasto_id) = 1)
);
create index comprobantes_mov_ix on public.comprobantes (movimiento_carli_id);
create index comprobantes_tra_ix on public.comprobantes (transferencia_carli_id);
create index comprobantes_gas_ix on public.comprobantes (gasto_id);

-- ---------- Cierres e historial ----------
create table public.cierres_diarios (
  id          uuid primary key default gen_random_uuid(),
  fecha       date not null,
  version     int not null,
  datos       jsonb not null,
  created_by  uuid not null references public.usuarios (id),
  created_at  timestamptz not null default now(),
  unique (fecha, version)
);

create table public.cierres_mensuales (
  id          uuid primary key default gen_random_uuid(),
  periodo     date not null check (extract(day from periodo) = 1),
  version     int not null,
  datos       jsonb not null,
  created_by  uuid not null references public.usuarios (id),
  created_at  timestamptz not null default now(),
  unique (periodo, version)
);

create table public.historial_modificaciones (
  id           bigint generated always as identity primary key,
  tabla        text not null,
  registro_id  text not null,
  accion       text not null,
  antes        jsonb,
  despues      jsonb,
  motivo       text,
  usuario_id   uuid,
  created_at   timestamptz not null default now()
);
create index historial_registro_ix on public.historial_modificaciones (tabla, registro_id);
create index historial_fecha_ix on public.historial_modificaciones (created_at desc);

-- ---------- Datos iniciales (catálogos, no operaciones) ----------
insert into public.proveedores_credito (codigo, nombre) values ('HH', 'HH'), ('MZ', 'MZ');
insert into public.bancos (nombre) values ('Atlas'), ('Continental');
insert into public.categorias_gastos (nombre, orden) values
  ('Alquiler', 1), ('Electricidad', 2), ('Internet', 3), ('Agua', 4), ('Cases', 5),
  ('Vidrios', 6), ('Bolsas', 7), ('Cinta adhesiva', 8), ('Materiales de embalaje', 9),
  ('Limpieza', 10), ('Materiales de oficina', 11), ('Mantenimiento', 12), ('Otros gastos', 13);
-- =====================================================================
-- 0002 · FUNCIONES
-- Toda operación de dinero se graba con una función: una sola transacción,
-- validada en la base, con clave única para que un doble toque no duplique.
-- =====================================================================

-- ---------- Permisos ----------
create function public.es_activo() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios where id = auth.uid() and activo) $$;

create function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.usuarios where id = auth.uid() and activo and rol = 'admin') $$;

-- El primer usuario creado queda como administrador. Los siguientes entran
-- inactivos hasta que el administrador los habilite.
create function public.tg_usuario_nuevo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_primero boolean;
begin
  perform pg_advisory_xact_lock(7301);
  v_primero := not exists (select 1 from public.usuarios);
  insert into public.usuarios (id, email, nombre, rol, activo)
  values (new.id, coalesce(new.email, ''), split_part(coalesce(new.email, ''), '@', 1),
          case when v_primero then 'admin' else 'operador' end, v_primero);
  return new;
end $$;
create trigger usuario_nuevo after insert on auth.users
  for each row execute function public.tg_usuario_nuevo();

-- Usuarios que ya existían antes de instalar (el más antiguo queda como admin).
insert into public.usuarios (id, email, nombre, rol, activo)
select id, coalesce(email, ''), split_part(coalesce(email, ''), '@', 1),
       case when row_number() over (order by created_at) = 1 then 'admin' else 'operador' end,
       row_number() over (order by created_at) = 1
from auth.users
on conflict do nothing;

create function public.tg_queda_un_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7301);
  if not exists (select 1 from public.usuarios where rol = 'admin' and activo) then
    raise exception 'Tiene que quedar al menos un administrador activo.';
  end if;
  return null;
end $$;
create trigger queda_un_admin after update on public.usuarios
  for each row execute function public.tg_queda_un_admin();

-- ---------- Historial de modificaciones ----------
create function public.tg_auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_desp  jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and (v_antes - 'updated_at') = (v_desp - 'updated_at') then return null; end if;
  insert into public.historial_modificaciones (tabla, registro_id, accion, antes, despues, motivo, usuario_id)
  values (tg_table_name,
          coalesce(v_desp ->> 'id', v_antes ->> 'id', v_desp ->> 'clave'),
          case
            when tg_op = 'INSERT' then 'creación'
            when tg_op = 'DELETE' then 'quitado'
            when v_antes ->> 'anulado_at' is null and v_desp ->> 'anulado_at' is not null then 'anulación'
            else 'modificación' end,
          v_antes, v_desp, nullif(current_setting('app.motivo', true), ''), auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['compras','detalle_compras','facturas','movimientos_carli','transferencias_carli',
    'retiros_credito','detalle_retiros_credito','pagos_credito','comprobantes_credito','gastos_local',
    'comprobantes','cotizaciones','proveedores','bancos','cuentas_bancarias','categorias_gastos',
    'usuarios','configuraciones','cierres_diarios','cierres_mensuales']
  loop
    execute format('create trigger auditar after insert or update or delete on public.%I
                    for each row execute function public.tg_auditar()', t);
  end loop;
end $$;

-- ---------- Fechas futuras y días cerrados ----------
create function public.tg_control_fecha() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.fecha > public.hoy() then
    raise exception 'La fecha no puede ser posterior a hoy.';
  end if;
  if tg_op = 'UPDATE' and old.anulado_at is not null then
    raise exception 'Este movimiento está anulado y ya no se puede modificar.';
  end if;
  if exists (select 1 from public.cierres_diarios c
             where c.fecha = new.fecha or (tg_op = 'UPDATE' and c.fecha = old.fecha)) then
    if not public.es_admin() then
      raise exception 'Ese día ya está cerrado. Solo un administrador puede corregirlo.';
    end if;
    if nullif(btrim(coalesce(current_setting('app.motivo', true), '')), '') is null then
      raise exception 'DIA_CERRADO: ese día ya está cerrado. Escribí el motivo de la corrección para continuar.';
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['compras','movimientos_carli','transferencias_carli','retiros_credito','pagos_credito','gastos_local']
  loop
    execute format('create trigger control_fecha before insert or update on public.%I
                    for each row execute function public.tg_control_fecha()', t);
  end loop;
end $$;

-- ---------- Ayudantes internos ----------
create function public._iniciar(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_activo() then raise exception 'Tu usuario no está habilitado.'; end if;
  perform set_config('app.motivo', coalesce(p ->> 'motivo', ''), true);
  if nullif(p ->> 'fecha', '') is null then raise exception 'Falta la fecha.'; end if;
end $$;

create function public._texto(p jsonb, k text) returns text
language sql immutable set search_path = '' as $$ select nullif(btrim(p ->> k), '') $$;

create function public._numero(p jsonb, k text) returns numeric
language sql immutable set search_path = '' as $$ select nullif(btrim(p ->> k), '')::numeric $$;

create function public._cotizacion(p jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare v numeric := public._numero(p, 'cotizacion');
begin
  if v is not null and v <= 0 then raise exception 'La cotización tiene que ser mayor a cero.'; end if;
  if p ->> 'moneda' = 'USD' and v is null then raise exception 'Falta la cotización del dólar.'; end if;
  return v;
end $$;

-- ---------- Módulo 1 · Compras ----------
create function public.guardar_compra(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public._texto(p, 'id')::uuid;
  v_prov uuid;
  v_nombre text := public._texto(p, 'proveedor');
  v_mon public.moneda := (p ->> 'moneda')::public.moneda;
  v_cot numeric;
  v_ids uuid[] := '{}';
  v_det uuid;
  v_gs numeric;
  v_tot numeric; v_tot_gs numeric;
  it jsonb; a jsonb; n int := 0;
begin
  perform public._iniciar(p);
  v_cot := public._cotizacion(p);
  if v_nombre is null then raise exception 'Falta el proveedor.'; end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]')) = 0 then raise exception 'Agregá al menos un producto.'; end if;

  -- Totales calculados en la base a partir de los renglones, nunca los que manda la pantalla.
  select sum(x.c * x.pu), sum(round(x.c * x.pu * case when v_mon = 'USD' then v_cot else 1 end, 0)) into v_tot, v_tot_gs
  from (select public._numero(i, 'cantidad') c, round(public._numero(i, 'precio_unitario'), 2) pu
        from jsonb_array_elements(p -> 'items') i) x;

  insert into public.proveedores (nombre) values (v_nombre)
    on conflict (lower(btrim(nombre))) do nothing;
  select id into v_prov from public.proveedores where lower(btrim(nombre)) = lower(v_nombre);

  if v_id is null then
    insert into public.compras (clave, proveedor_id, fecha, moneda, cotizacion, total_original, total_gs, numero_factura, origen, observaciones, created_by)
    values ((p ->> 'clave')::uuid, v_prov, (p ->> 'fecha')::date, v_mon, v_cot, coalesce(v_tot, 0), coalesce(v_tot_gs, 0), public._texto(p, 'numero_factura'),
            coalesce(public._texto(p, 'origen'), 'manual'), public._texto(p, 'observaciones'), auth.uid())
    on conflict (clave) do nothing returning id into v_id;
    if v_id is null then
      return (select id from public.compras where clave = (p ->> 'clave')::uuid);
    end if;
  else
    update public.compras set proveedor_id = v_prov, fecha = (p ->> 'fecha')::date, moneda = v_mon, cotizacion = v_cot,
      total_original = coalesce(v_tot, 0), total_gs = coalesce(v_tot_gs, 0),
      numero_factura = public._texto(p, 'numero_factura'), observaciones = public._texto(p, 'observaciones'), updated_at = now()
    where id = v_id;
    if not found then raise exception 'No se encontró la compra.'; end if;
  end if;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    n := n + 1;
    if public._texto(it, 'producto') is null then raise exception 'Falta el nombre del producto %.', n; end if;
    if coalesce(public._numero(it, 'cantidad'), 0) <= 0 then raise exception 'Falta la cantidad del producto %.', n; end if;
    if public._numero(it, 'precio_unitario') is null then raise exception 'Falta el precio del producto %.', n; end if;
    v_gs := round((it ->> 'cantidad')::int * round(public._numero(it, 'precio_unitario'), 2)
                  * case when v_mon = 'USD' then v_cot else 1 end, 0);
    v_det := public._texto(it, 'id')::uuid;
    if v_det is null then
      insert into public.detalle_compras (compra_id, linea, producto, marca, modelo, capacidad, color, cantidad, precio_unitario, total_gs)
      values (v_id, n, public._texto(it, 'producto'), public._texto(it, 'marca'), public._texto(it, 'modelo'),
              public._texto(it, 'capacidad'), public._texto(it, 'color'), (it ->> 'cantidad')::int,
              public._numero(it, 'precio_unitario'), v_gs)
      returning id into v_det;
    else
      update public.detalle_compras set linea = n, producto = public._texto(it, 'producto'), marca = public._texto(it, 'marca'),
        modelo = public._texto(it, 'modelo'), capacidad = public._texto(it, 'capacidad'), color = public._texto(it, 'color'),
        cantidad = (it ->> 'cantidad')::int, precio_unitario = public._numero(it, 'precio_unitario'), total_gs = v_gs
      where id = v_det and compra_id = v_id;
      if not found then raise exception 'Un producto de la compra ya no existe. Volvé a abrirla.'; end if;
    end if;
    v_ids := v_ids || v_det;
  end loop;

  -- Lo que se quita de una compra queda guardado en historial_modificaciones.
  delete from public.detalle_compras where compra_id = v_id and id <> all (v_ids);

  for a in select * from jsonb_array_elements(coalesce(p -> 'archivos', '[]')) loop
    insert into public.facturas (compra_id, ruta, nombre, mime, datos_ia, created_by)
    values (v_id, a ->> 'ruta', a ->> 'nombre', a ->> 'mime', a -> 'datos_ia', auth.uid());
  end loop;
  return v_id;
end $$;

-- ---------- Módulo 2 · Carli ----------
create function public.guardar_dinero_carli(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public._texto(p, 'id')::uuid;
  v_gs numeric := round(coalesce(public._numero(p, 'importe_gs'), 0), 0);
  v_usd numeric := round(coalesce(public._numero(p, 'importe_usd'), 0), 2);
  v_cot numeric := public._numero(p, 'cotizacion');
  a jsonb;
begin
  perform public._iniciar(p);
  if v_gs < 0 or v_usd < 0 or v_gs + v_usd = 0 then raise exception 'Cargá un importe en guaraníes, en dólares o en ambos.'; end if;
  if v_usd > 0 and coalesce(v_cot, 0) <= 0 then raise exception 'Falta la cotización del dólar.'; end if;
  if v_id is null then
    insert into public.movimientos_carli (clave, tipo, fecha, importe_gs, importe_usd, cotizacion, observaciones, created_by)
    values ((p ->> 'clave')::uuid, (p ->> 'tipo')::public.tipo_carli, (p ->> 'fecha')::date, v_gs, v_usd, v_cot,
            public._texto(p, 'observaciones'), auth.uid())
    on conflict (clave) do nothing returning id into v_id;
    if v_id is null then return (select id from public.movimientos_carli where clave = (p ->> 'clave')::uuid); end if;
  else
    update public.movimientos_carli set tipo = (p ->> 'tipo')::public.tipo_carli, fecha = (p ->> 'fecha')::date,
      importe_gs = v_gs, importe_usd = v_usd, cotizacion = v_cot, observaciones = public._texto(p, 'observaciones'), updated_at = now()
    where id = v_id;
    if not found then raise exception 'No se encontró el movimiento.'; end if;
  end if;
  for a in select * from jsonb_array_elements(coalesce(p -> 'archivos', '[]')) loop
    insert into public.comprobantes (movimiento_carli_id, ruta, nombre, mime, created_by)
    values (v_id, a ->> 'ruta', a ->> 'nombre', a ->> 'mime', auth.uid());
  end loop;
  return v_id;
end $$;

create function public.guardar_transferencia_carli(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public._texto(p, 'id')::uuid;
  v_imp numeric := public._numero(p, 'importe');
  v_cot numeric;
  a jsonb;
begin
  perform public._iniciar(p);
  v_cot := public._cotizacion(p);
  if coalesce(v_imp, 0) <= 0 then raise exception 'Falta el importe transferido.'; end if;
  if v_id is null then
    insert into public.transferencias_carli (clave, fecha, importe, moneda, cotizacion, banco_origen_id, banco_destino_id,
      cuenta_destino_id, cuenta_destino, titular, referencia, observaciones, created_by)
    values ((p ->> 'clave')::uuid, (p ->> 'fecha')::date, v_imp, (p ->> 'moneda')::public.moneda, v_cot,
      public._texto(p, 'banco_origen_id')::uuid, public._texto(p, 'banco_destino_id')::uuid,
      public._texto(p, 'cuenta_destino_id')::uuid, public._texto(p, 'cuenta_destino'), public._texto(p, 'titular'),
      public._texto(p, 'referencia'), public._texto(p, 'observaciones'), auth.uid())
    on conflict (clave) do nothing returning id into v_id;
    if v_id is null then return (select id from public.transferencias_carli where clave = (p ->> 'clave')::uuid); end if;
  else
    update public.transferencias_carli set fecha = (p ->> 'fecha')::date, importe = v_imp,
      moneda = (p ->> 'moneda')::public.moneda, cotizacion = v_cot,
      banco_origen_id = public._texto(p, 'banco_origen_id')::uuid, banco_destino_id = public._texto(p, 'banco_destino_id')::uuid,
      cuenta_destino_id = public._texto(p, 'cuenta_destino_id')::uuid, cuenta_destino = public._texto(p, 'cuenta_destino'),
      titular = public._texto(p, 'titular'), referencia = public._texto(p, 'referencia'),
      observaciones = public._texto(p, 'observaciones'), updated_at = now()
    where id = v_id;
    if not found then raise exception 'No se encontró la transferencia.'; end if;
  end if;
  for a in select * from jsonb_array_elements(coalesce(p -> 'archivos', '[]')) loop
    insert into public.comprobantes (transferencia_carli_id, ruta, nombre, mime, created_by)
    values (v_id, a ->> 'ruta', a ->> 'nombre', a ->> 'mime', auth.uid());
  end loop;
  return v_id;
end $$;

-- ---------- Módulo 3 · Créditos ----------
create function public.guardar_retiro(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public._texto(p, 'id')::uuid;
  v_prov uuid;
  v_mon public.moneda := (p ->> 'moneda')::public.moneda;
  v_cot numeric;
  v_viejo public.retiros_credito;
  v_pagado boolean := false;
  v_ids uuid[] := '{}';
  v_det uuid; v_gs numeric; v_cant int; v_precio numeric;
  v_tot numeric; v_tot_gs numeric;
  it jsonb; a jsonb; n int := 0;
begin
  perform public._iniciar(p);
  v_cot := public._cotizacion(p);
  select id into v_prov from public.proveedores_credito where codigo = p ->> 'proveedor';
  if v_prov is null then raise exception 'Elegí el proveedor: HH o MZ.'; end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]')) = 0 then raise exception 'Agregá al menos un dispositivo.'; end if;

  -- Totales calculados en la base a partir de los renglones, nunca los que manda la pantalla.
  select sum(x.c * x.pu), sum(round(x.c * x.pu * case when v_mon = 'USD' then v_cot else 1 end, 0)) into v_tot, v_tot_gs
  from (select public._numero(i, 'cantidad') c, round(public._numero(i, 'precio_unitario'), 2) pu
        from jsonb_array_elements(p -> 'items') i) x;

  if v_id is null then
    insert into public.retiros_credito (clave, proveedor_credito_id, fecha, moneda, cotizacion, total_original, total_gs, incluido_en_compras, observaciones, created_by)
    values ((p ->> 'clave')::uuid, v_prov, (p ->> 'fecha')::date, v_mon, v_cot, coalesce(v_tot, 0), coalesce(v_tot_gs, 0),
            coalesce((p ->> 'incluido_en_compras')::boolean, false), public._texto(p, 'observaciones'), auth.uid())
    on conflict (clave) do nothing returning id into v_id;
    if v_id is null then return (select id from public.retiros_credito where clave = (p ->> 'clave')::uuid); end if;
  else
    select * into v_viejo from public.retiros_credito where id = v_id for update;
    if not found then raise exception 'No se encontró el retiro.'; end if;
    perform 1 from public.detalle_retiros_credito where retiro_id = v_id for update;
    v_pagado := exists (select 1 from public.pagos_credito g join public.detalle_retiros_credito d on d.id = g.detalle_id
                        where d.retiro_id = v_id and g.anulado_at is null);
    if v_pagado and (v_viejo.proveedor_credito_id, v_viejo.fecha, v_viejo.moneda, coalesce(v_viejo.cotizacion, 0))
        is distinct from (v_prov, (p ->> 'fecha')::date, v_mon, coalesce(v_cot, 0)) then
      raise exception 'Este retiro ya tiene pagos. Para cambiar proveedor, fecha, moneda o cotización, primero anulá los pagos.';
    end if;
    update public.retiros_credito set proveedor_credito_id = v_prov, fecha = (p ->> 'fecha')::date, moneda = v_mon, cotizacion = v_cot,
      total_original = coalesce(v_tot, 0), total_gs = coalesce(v_tot_gs, 0),
      incluido_en_compras = coalesce((p ->> 'incluido_en_compras')::boolean, false),
      observaciones = public._texto(p, 'observaciones'), updated_at = now()
    where id = v_id;
  end if;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    n := n + 1;
    v_cant := public._numero(it, 'cantidad')::int;
    v_precio := round(public._numero(it, 'precio_unitario'), 2);
    if public._texto(it, 'modelo') is null then raise exception 'Falta el modelo del dispositivo %.', n; end if;
    if coalesce(v_cant, 0) <= 0 then raise exception 'Falta la cantidad del dispositivo %.', n; end if;
    if coalesce(v_precio, 0) <= 0 then raise exception 'Falta el precio del dispositivo %.', n; end if;
    v_gs := round(v_cant * v_precio * case when v_mon = 'USD' then v_cot else 1 end, 0);
    v_det := public._texto(it, 'id')::uuid;
    if v_det is null then
      insert into public.detalle_retiros_credito (retiro_id, linea, marca, modelo, capacidad, color, cantidad, precio_unitario, total_gs)
      values (v_id, n, public._texto(it, 'marca'), public._texto(it, 'modelo'), public._texto(it, 'capacidad'),
              public._texto(it, 'color'), v_cant, v_precio, v_gs)
      returning id into v_det;
    else
      if exists (select 1 from public.pagos_credito where detalle_id = v_det and anulado_at is null)
         and exists (select 1 from public.detalle_retiros_credito where id = v_det and (cantidad <> v_cant or precio_unitario <> v_precio)) then
        raise exception 'El dispositivo % ya tiene pagos. Para cambiar cantidad o precio, primero anulá los pagos.', n;
      end if;
      update public.detalle_retiros_credito set linea = n, marca = public._texto(it, 'marca'), modelo = public._texto(it, 'modelo'),
        capacidad = public._texto(it, 'capacidad'), color = public._texto(it, 'color'), cantidad = v_cant,
        precio_unitario = v_precio, total_gs = v_gs
      where id = v_det and retiro_id = v_id;
      if not found then raise exception 'Un dispositivo del retiro ya no existe. Volvé a abrirlo.'; end if;
    end if;
    v_ids := v_ids || v_det;
  end loop;

  if exists (select 1 from public.pagos_credito g join public.detalle_retiros_credito d on d.id = g.detalle_id
             where d.retiro_id = v_id and d.id <> all (v_ids)) then
    raise exception 'No se puede quitar un dispositivo que tiene pagos registrados.';
  end if;
  delete from public.detalle_retiros_credito where retiro_id = v_id and id <> all (v_ids);

  for a in select * from jsonb_array_elements(coalesce(p -> 'archivos', '[]')) loop
    insert into public.comprobantes_credito (retiro_id, ruta, nombre, mime, created_by)
    values (v_id, a ->> 'ruta', a ->> 'nombre', a ->> 'mime', auth.uid());
  end loop;
  return v_id;
end $$;

-- La deuda se fija en guaraníes el día del retiro y no cambia si sube el dólar.
--  · Pago en Gs:                    descuenta esos Gs.
--  · Pago en USD de deuda en USD:   descuenta esos USD, a la cotización del retiro.
--  · Pago en USD de deuda en Gs:    descuenta los Gs a la cotización del pago.
create function public.guardar_pago_credito(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public._texto(p, 'id')::uuid;
  v_det uuid := public._texto(p, 'detalle_id')::uuid;
  v_imp numeric := round(public._numero(p, 'importe'), 2);
  v_mon public.moneda := (p ->> 'moneda')::public.moneda;
  v_cot numeric; v_total numeric; v_saldo numeric; v_apl numeric; v_tol numeric := 0; v_base numeric;
  r public.retiros_credito;
  v_repetido uuid;
  a jsonb;
begin
  perform public._iniciar(p);
  v_cot := public._cotizacion(p);
  if coalesce(v_imp, 0) <= 0 then raise exception 'Falta el importe pagado.'; end if;

  if v_id is not null then
    select detalle_id into v_det from public.pagos_credito where id = v_id;
  end if;
  -- El bloqueo de la fila ordena los pagos simultáneos del mismo dispositivo.
  select total_gs into v_total from public.detalle_retiros_credito where id = v_det for update;
  if not found then raise exception 'No se encontró el dispositivo.'; end if;

  if v_id is null then
    select id into v_repetido from public.pagos_credito where clave = (p ->> 'clave')::uuid;
    if found then return v_repetido; end if;
  end if;

  select rc.* into r from public.retiros_credito rc join public.detalle_retiros_credito d on d.retiro_id = rc.id where d.id = v_det;
  if r.anulado_at is not null then raise exception 'El retiro está anulado.'; end if;
  if (p ->> 'fecha')::date < r.fecha then raise exception 'El pago no puede tener una fecha anterior al retiro.'; end if;

  select v_total - coalesce(sum(aplicado_gs), 0) into v_saldo from public.pagos_credito
  where detalle_id = v_det and anulado_at is null and id is distinct from v_id;
  if v_saldo <= 0 then raise exception 'Este dispositivo ya está pagado.'; end if;

  if v_mon = 'PYG' then
    v_apl := round(v_imp, 0);
  else
    v_base := case when r.moneda = 'USD' then r.cotizacion else v_cot end;
    v_apl := round(v_imp * v_base, 0);
    v_tol := ceil(v_base * 0.01);                    -- hasta 1 centavo de dólar por redondeo
  end if;
  if abs(v_apl - v_saldo) <= v_tol then v_apl := v_saldo; end if;
  if v_apl > v_saldo then
    raise exception 'El pago supera el saldo pendiente de este dispositivo (Gs. %).', replace(to_char(v_saldo, 'FM999,999,999,999'), ',', '.');
  end if;

  if v_id is null then
    insert into public.pagos_credito (clave, detalle_id, fecha, importe, moneda, cotizacion, aplicado_gs, banco_id, observaciones, created_by)
    values ((p ->> 'clave')::uuid, v_det, (p ->> 'fecha')::date, v_imp, v_mon, v_cot, v_apl,
            public._texto(p, 'banco_id')::uuid, public._texto(p, 'observaciones'), auth.uid())
    returning id into v_id;
  else
    update public.pagos_credito set fecha = (p ->> 'fecha')::date, importe = v_imp, moneda = v_mon, cotizacion = v_cot,
      aplicado_gs = v_apl, banco_id = public._texto(p, 'banco_id')::uuid, observaciones = public._texto(p, 'observaciones'), updated_at = now()
    where id = v_id;
  end if;
  for a in select * from jsonb_array_elements(coalesce(p -> 'archivos', '[]')) loop
    insert into public.comprobantes_credito (pago_id, ruta, nombre, mime, created_by)
    values (v_id, a ->> 'ruta', a ->> 'nombre', a ->> 'mime', auth.uid());
  end loop;
  return v_id;
end $$;

-- ---------- Módulo 4 · Gastos ----------
create function public.guardar_gasto(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public._texto(p, 'id')::uuid;
  v_imp numeric := public._numero(p, 'importe');
  v_cot numeric;
  a jsonb;
begin
  perform public._iniciar(p);
  v_cot := public._cotizacion(p);
  if public._texto(p, 'categoria_id') is null then raise exception 'Elegí una categoría.'; end if;
  if coalesce(v_imp, 0) <= 0 then raise exception 'Falta el importe.'; end if;
  if v_id is null then
    insert into public.gastos_local (clave, fecha, categoria_id, descripcion, importe, moneda, cotizacion, observaciones, created_by)
    values ((p ->> 'clave')::uuid, (p ->> 'fecha')::date, (p ->> 'categoria_id')::uuid, public._texto(p, 'descripcion'),
            v_imp, (p ->> 'moneda')::public.moneda, v_cot, public._texto(p, 'observaciones'), auth.uid())
    on conflict (clave) do nothing returning id into v_id;
    if v_id is null then return (select id from public.gastos_local where clave = (p ->> 'clave')::uuid); end if;
  else
    update public.gastos_local set fecha = (p ->> 'fecha')::date, categoria_id = (p ->> 'categoria_id')::uuid,
      descripcion = public._texto(p, 'descripcion'), importe = v_imp, moneda = (p ->> 'moneda')::public.moneda, cotizacion = v_cot,
      observaciones = public._texto(p, 'observaciones'), updated_at = now()
    where id = v_id;
    if not found then raise exception 'No se encontró el gasto.'; end if;
  end if;
  for a in select * from jsonb_array_elements(coalesce(p -> 'archivos', '[]')) loop
    insert into public.comprobantes (gasto_id, ruta, nombre, mime, created_by)
    values (v_id, a ->> 'ruta', a ->> 'nombre', a ->> 'mime', auth.uid());
  end loop;
  return v_id;
end $$;

-- ---------- Anular (nunca se borra) ----------
create function public.anular_movimiento(p_tipo text, p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_tabla text; n int;
begin
  if not public.es_activo() then raise exception 'Tu usuario no está habilitado.'; end if;
  if nullif(btrim(coalesce(p_motivo, '')), '') is null then raise exception 'Escribí el motivo de la anulación.'; end if;
  perform set_config('app.motivo', p_motivo, true);
  v_tabla := case p_tipo when 'compra' then 'compras' when 'carli_dinero' then 'movimientos_carli'
    when 'carli_transferencia' then 'transferencias_carli' when 'retiro' then 'retiros_credito'
    when 'pago' then 'pagos_credito' when 'gasto' then 'gastos_local' end;
  if v_tabla is null then raise exception 'Tipo de movimiento desconocido.'; end if;
  if p_tipo = 'retiro' then
    perform 1 from public.detalle_retiros_credito where retiro_id = p_id for update;
    if exists (select 1 from public.pagos_credito g join public.detalle_retiros_credito d on d.id = g.detalle_id
               where d.retiro_id = p_id and g.anulado_at is null) then
      raise exception 'Este retiro tiene pagos. Anulá primero los pagos.';
    end if;
  end if;
  execute format('update public.%I set anulado_at = now(), updated_at = now() where id = $1', v_tabla) using p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No se encontró el movimiento.'; end if;
end $$;

-- ---------- Vistas ----------
create view public.v_creditos with (security_invoker = true) as
select d.id, d.retiro_id, pc.codigo as proveedor, r.fecha, r.moneda, r.cotizacion, r.incluido_en_compras, r.observaciones,
       d.linea, d.marca, d.modelo, d.capacidad, d.color,
       concat_ws(' ', d.marca, d.modelo, d.capacidad, d.color) as dispositivo,
       d.cantidad, d.precio_unitario, d.total_original, d.total_gs,
       coalesce(g.pagado, 0) as pagado_gs, d.total_gs - coalesce(g.pagado, 0) as saldo_gs,
       case when coalesce(g.pagado, 0) = 0 then 'PENDIENTE'
            when g.pagado < d.total_gs then 'PAGADO PARCIALMENTE' else 'PAGADO' end as estado,
       g.ultimo_pago, r.created_at
from public.detalle_retiros_credito d
join public.retiros_credito r on r.id = d.retiro_id
join public.proveedores_credito pc on pc.id = r.proveedor_credito_id
left join lateral (select sum(aplicado_gs) pagado, max(fecha) ultimo_pago from public.pagos_credito
                   where detalle_id = d.id and anulado_at is null) g on true
where r.anulado_at is null;

create view public.v_pagos with (security_invoker = true) as
select g.id, g.detalle_id, d.retiro_id, pc.codigo as proveedor, g.fecha, r.fecha as fecha_retiro,
       concat_ws(' ', d.marca, d.modelo, d.capacidad, d.color) as dispositivo,
       g.importe, g.moneda, g.cotizacion, g.total_gs, g.aplicado_gs, g.banco_id, b.nombre as banco,
       g.observaciones, g.created_at,
       exists (select 1 from public.comprobantes_credito c where c.pago_id = g.id) as con_comprobante
from public.pagos_credito g
join public.detalle_retiros_credito d on d.id = g.detalle_id
join public.retiros_credito r on r.id = d.retiro_id
join public.proveedores_credito pc on pc.id = r.proveedor_credito_id
left join public.bancos b on b.id = g.banco_id
where g.anulado_at is null;

create view public.v_movimientos with (security_invoker = true) as
select x.*, lower(concat_ws(' ', x.titulo, x.contraparte, x.categoria, x.detalle)) as busqueda from (
  select 'compra'::text as tipo, c.id, c.id as abrir_id, c.fecha, c.created_at,
         coalesce((select string_agg(concat_ws(' ', d.producto,
                    case when d.capacidad is not null and position(lower(d.capacidad) in lower(d.producto)) = 0 then d.capacidad end,
                    case when d.color is not null and position(lower(d.color) in lower(d.producto)) = 0 then d.color end), ', ' order by d.linea)
                   from public.detalle_compras d where d.compra_id = c.id), 'Compra') as titulo,
         pr.nombre as contraparte, null::text as categoria, c.moneda, c.total_original as importe, c.cotizacion, c.total_gs,
         'REGISTRADO'::text as estado, c.anulado_at is not null as anulado,
         concat_ws(' ', c.numero_factura, c.observaciones,
           (select string_agg(concat_ws(' ', d.marca, d.modelo), ' ') from public.detalle_compras d where d.compra_id = c.id)) as detalle
  from public.compras c join public.proveedores pr on pr.id = c.proveedor_id
  union all
  select case m.tipo when 'utilizado' then 'carli_utilizado' else 'carli_recibido' end, m.id, m.id, m.fecha, m.created_at,
         case m.tipo when 'utilizado' then 'Dinero utilizado de Carli' else 'Dinero recibido de Carli' end,
         'Carli', null, 'PYG', m.total_gs, m.cotizacion, m.total_gs, 'REGISTRADO', m.anulado_at is not null, m.observaciones
  from public.movimientos_carli m
  union all
  select 'carli_transferencia', t.id, t.id, t.fecha, t.created_at, 'Transferencia a Carli', 'Carli', null, t.moneda, t.importe,
         t.cotizacion, t.total_gs, 'REGISTRADO', t.anulado_at is not null,
         concat_ws(' ', bo.nombre, bd.nombre, t.titular, t.referencia, t.observaciones)
  from public.transferencias_carli t
  left join public.bancos bo on bo.id = t.banco_origen_id left join public.bancos bd on bd.id = t.banco_destino_id
  union all
  select 'retiro', d.id, r.id, r.fecha, r.created_at, concat_ws(' ', d.marca, d.modelo, d.capacidad, d.color), pc.codigo, null,
         r.moneda, d.total_original, r.cotizacion, d.total_gs,
         case when coalesce(g.p, 0) = 0 then 'PENDIENTE' when g.p < d.total_gs then 'PAGADO PARCIALMENTE' else 'PAGADO' end,
         r.anulado_at is not null, r.observaciones
  from public.detalle_retiros_credito d join public.retiros_credito r on r.id = d.retiro_id
  join public.proveedores_credito pc on pc.id = r.proveedor_credito_id
  left join lateral (select sum(aplicado_gs) p from public.pagos_credito where detalle_id = d.id and anulado_at is null) g on true
  union all
  select 'pago', g.id, g.id, g.fecha, g.created_at, 'Pago de ' || concat_ws(' ', d.marca, d.modelo, d.capacidad, d.color), pc.codigo, null,
         g.moneda, g.importe, g.cotizacion, g.total_gs, 'REGISTRADO', g.anulado_at is not null, concat_ws(' ', b.nombre, g.observaciones)
  from public.pagos_credito g join public.detalle_retiros_credito d on d.id = g.detalle_id
  join public.retiros_credito r on r.id = d.retiro_id join public.proveedores_credito pc on pc.id = r.proveedor_credito_id
  left join public.bancos b on b.id = g.banco_id
  union all
  select 'gasto', e.id, e.id, e.fecha, e.created_at, coalesce(e.descripcion, k.nombre), null, k.nombre, e.moneda, e.importe,
         e.cotizacion, e.total_gs, 'REGISTRADO', e.anulado_at is not null, e.observaciones
  from public.gastos_local e join public.categorias_gastos k on k.id = e.categoria_id
) x;

create view public.v_archivos with (security_invoker = true) as
select f.id, f.ruta, f.nombre, f.mime, f.created_at, 'compra'::text as tipo, c.id as abrir_id, c.fecha, pr.nombre as contraparte
from public.facturas f join public.compras c on c.id = f.compra_id join public.proveedores pr on pr.id = c.proveedor_id
union all
select x.id, x.ruta, x.nombre, x.mime, x.created_at, 'retiro', r.id, r.fecha, pc.codigo
from public.comprobantes_credito x join public.retiros_credito r on r.id = x.retiro_id
join public.proveedores_credito pc on pc.id = r.proveedor_credito_id
union all
select x.id, x.ruta, x.nombre, x.mime, x.created_at, 'pago', g.id, g.fecha, pc.codigo
from public.comprobantes_credito x join public.pagos_credito g on g.id = x.pago_id
join public.detalle_retiros_credito d on d.id = g.detalle_id join public.retiros_credito r on r.id = d.retiro_id
join public.proveedores_credito pc on pc.id = r.proveedor_credito_id
union all
select x.id, x.ruta, x.nombre, x.mime, x.created_at, 'carli_dinero', m.id, m.fecha, 'Carli'
from public.comprobantes x join public.movimientos_carli m on m.id = x.movimiento_carli_id
union all
select x.id, x.ruta, x.nombre, x.mime, x.created_at, 'carli_transferencia', t.id, t.fecha, 'Carli'
from public.comprobantes x join public.transferencias_carli t on t.id = x.transferencia_carli_id
union all
select x.id, x.ruta, x.nombre, x.mime, x.created_at, 'gasto', e.id, e.fecha, k.nombre
from public.comprobantes x join public.gastos_local e on e.id = x.gasto_id join public.categorias_gastos k on k.id = e.categoria_id;

-- ---------- Informes ----------
-- Una sola función calcula cualquier período. Dashboard, balance, cierres y
-- exportaciones salen de acá, así los números siempre coinciden.
create function public.informe(p_desde date, p_hasta date) returns jsonb
language sql stable security invoker set search_path = '' as $$
with
c as (select * from public.compras where anulado_at is null and fecha between p_desde and p_hasta),
d as (select dc.*, c.fecha, c.proveedor_id, c.moneda from public.detalle_compras dc join c on c.id = dc.compra_id),
prov as (
  select pr.nombre, count(distinct d.compra_id) compras, count(*) productos, sum(d.cantidad) unidades, sum(d.total_gs) total_gs,
         coalesce(sum(d.total_original) filter (where d.moneda = 'USD'), 0) total_usd
  from d join public.proveedores pr on pr.id = d.proveedor_id group by pr.nombre),
dia as (
  select fecha, count(distinct compra_id) compras, count(*) productos, sum(cantidad) unidades, sum(total_gs) total_gs,
         coalesce(sum(total_original) filter (where moneda = 'USD'), 0) total_usd,
         coalesce(sum(total_original) filter (where moneda = 'PYG'), 0) total_pyg
  from d group by fecha),
prod as (
  select min(concat_ws(' ', producto,
           case when capacidad is not null and position(lower(capacidad) in lower(producto)) = 0 then capacidad end,
           case when color is not null and position(lower(color) in lower(producto)) = 0 then color end)) nombre,
         sum(cantidad) unidades, sum(total_gs) total_gs
  from d group by lower(concat_ws(' ', producto,
           case when capacidad is not null and position(lower(capacidad) in lower(producto)) = 0 then capacidad end,
           case when color is not null and position(lower(color) in lower(producto)) = 0 then color end))
  order by 2 desc, 3 desc limit 10),
m as (select * from public.movimientos_carli where anulado_at is null and fecha <= p_hasta),
t as (select * from public.transferencias_carli where anulado_at is null and fecha <= p_hasta),
carli as (
  select coalesce((select sum(total_gs) from m where tipo = 'recibido' and fecha >= p_desde), 0) recibido,
         coalesce((select sum(total_gs) from m where tipo = 'utilizado' and fecha >= p_desde), 0) utilizado,
         coalesce((select sum(total_gs) from t where fecha >= p_desde), 0) devuelto,
         coalesce((select sum(total_gs) from m where tipo = 'utilizado'), 0) utilizado_total,
         coalesce((select sum(total_gs) from t), 0) devuelto_total),
rd as (
  select r.proveedor_credito_id prov, r.fecha, r.incluido_en_compras, dr.id, dr.cantidad, dr.total_gs,
         coalesce((select sum(aplicado_gs) from public.pagos_credito g where g.detalle_id = dr.id and g.anulado_at is null and g.fecha <= p_hasta), 0) pagado
  from public.detalle_retiros_credito dr join public.retiros_credito r on r.id = dr.retiro_id
  where r.anulado_at is null and r.fecha <= p_hasta),
pg as (
  select r.proveedor_credito_id prov, g.aplicado_gs, g.total_gs from public.pagos_credito g
  join public.detalle_retiros_credito dr on dr.id = g.detalle_id join public.retiros_credito r on r.id = dr.retiro_id
  where g.anulado_at is null and g.fecha between p_desde and p_hasta),
cred as (
  select pc.codigo,
    coalesce((select sum(total_gs) from rd where prov = pc.id and fecha >= p_desde), 0) retirado,
    coalesce((select sum(total_gs) from rd where prov = pc.id and fecha >= p_desde and not incluido_en_compras), 0) retirado_fuera_compras,
    coalesce((select sum(aplicado_gs) from pg where prov = pc.id), 0) pagado,
    coalesce((select sum(total_gs) from pg where prov = pc.id), 0) desembolsado,
    coalesce((select sum(total_gs - pagado) from rd where prov = pc.id), 0) saldo,
    coalesce((select sum(cantidad) from rd where prov = pc.id and fecha >= p_desde), 0) dispositivos_retirados,
    coalesce((select sum(cantidad) from rd where prov = pc.id and pagado < total_gs), 0) dispositivos_pendientes,
    coalesce((select sum(cantidad) from rd where prov = pc.id and fecha >= p_desde and pagado >= total_gs), 0) dispositivos_pagados
  from public.proveedores_credito pc),
e as (
  select x.*, k.nombre categoria, k.orden from public.gastos_local x join public.categorias_gastos k on k.id = x.categoria_id
  where x.anulado_at is null and x.fecha between p_desde and p_hasta)
select jsonb_build_object(
  'desde', p_desde, 'hasta', p_hasta,
  'compras', jsonb_build_object(
    'total_gs', coalesce((select sum(total_gs) from c), 0),
    'total_usd', coalesce((select sum(total_original) from c where moneda = 'USD'), 0),
    'total_pyg', coalesce((select sum(total_original) from c where moneda = 'PYG'), 0),
    'compras', (select count(*) from c), 'productos', (select count(*) from d),
    'unidades', coalesce((select sum(cantidad) from d), 0),
    'por_proveedor', coalesce((select jsonb_agg(to_jsonb(prov) order by total_gs desc) from prov), '[]'),
    'por_fecha', coalesce((select jsonb_agg(to_jsonb(dia) order by fecha) from dia), '[]'),
    'mas_comprados', coalesce((select jsonb_agg(to_jsonb(prod) order by unidades desc, total_gs desc) from prod), '[]')),
  'carli', (select jsonb_build_object('recibido', recibido, 'utilizado', utilizado, 'devuelto', devuelto,
    'utilizado_total', utilizado_total, 'devuelto_total', devuelto_total, 'saldo', utilizado_total - devuelto_total,
    'estado', case when utilizado_total > devuelto_total then 'DEUDA PENDIENTE'
                   when utilizado_total < devuelto_total then 'SALDO A FAVOR' else 'CUENTA SALDADA' end) from carli),
  'creditos', (select jsonb_object_agg(codigo, to_jsonb(cred) - 'codigo') from cred),
  'gastos', jsonb_build_object(
    'total_gs', coalesce((select sum(total_gs) from e), 0),
    'por_categoria', coalesce((select jsonb_agg(jsonb_build_object('nombre', categoria, 'total_gs', s, 'cantidad', n) order by orden, categoria)
      from (select categoria, orden, sum(total_gs) s, count(*) n from e group by 1, 2) q), '[]'),
    'por_fecha', coalesce((select jsonb_agg(jsonb_build_object('fecha', fecha, 'total_gs', s) order by fecha)
      from (select fecha, sum(total_gs) s from e group by 1) q), '[]')),
  'mercaderia_total', coalesce((select sum(total_gs) from c), 0) + (select sum(retirado_fuera_compras) from cred),
  'compromisos', (select greatest(utilizado_total - devuelto_total, 0) from carli) + (select sum(saldo) from cred)
) $$;

create function public.panel() returns jsonb
language sql stable security invoker set search_path = '' as $$
select jsonb_build_object(
  'fecha', public.hoy(),
  'cotizacion', (select jsonb_build_object('valor', valor, 'fecha', fecha) from public.cotizaciones order by fecha desc, created_at desc limit 1),
  'dia', public.informe(public.hoy(), public.hoy()),
  'mes', public.informe(date_trunc('month', public.hoy())::date, public.hoy()),
  'dia_cerrado', exists (select 1 from public.cierres_diarios where fecha = public.hoy()),
  'ultimos', coalesce((select jsonb_agg(to_jsonb(u) - 'busqueda' - 'detalle' order by created_at desc)
     from (select * from public.v_movimientos where not anulado order by created_at desc limit 8) u), '[]')) $$;

create function public.serie_mensual(p_hasta date, p_meses int default 6) returns jsonb
language sql stable security invoker set search_path = '' as $$
select coalesce(jsonb_agg(jsonb_build_object('mes', mes,
  'compras', coalesce((select sum(total_gs) from public.compras where anulado_at is null and date_trunc('month', fecha) = mes), 0),
  'gastos', coalesce((select sum(total_gs) from public.gastos_local where anulado_at is null and date_trunc('month', fecha) = mes), 0)) order by mes), '[]')
from (select generate_series(date_trunc('month', p_hasta) - make_interval(months => p_meses - 1), date_trunc('month', p_hasta), '1 month')::date mes) s $$;

-- ---------- Cierres ----------
create function public.cerrar_dia(p_fecha date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.es_activo() then raise exception 'Tu usuario no está habilitado.'; end if;
  if p_fecha > public.hoy() then raise exception 'No se puede cerrar un día que todavía no llegó.'; end if;
  perform pg_advisory_xact_lock(7302);
  insert into public.cierres_diarios (fecha, version, datos, created_by)
  values (p_fecha, coalesce((select max(version) from public.cierres_diarios where fecha = p_fecha), 0) + 1,
          public.informe(p_fecha, p_fecha), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create function public.cerrar_mes(p_periodo date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_ini date := date_trunc('month', p_periodo)::date;
begin
  if not public.es_activo() then raise exception 'Tu usuario no está habilitado.'; end if;
  if v_ini > public.hoy() then raise exception 'No se puede cerrar un mes que todavía no llegó.'; end if;
  perform pg_advisory_xact_lock(7302);
  insert into public.cierres_mensuales (periodo, version, datos, created_by)
  values (v_ini, coalesce((select max(version) from public.cierres_mensuales where periodo = v_ini), 0) + 1,
          public.informe(v_ini, (v_ini + interval '1 month - 1 day')::date), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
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
commit;
select 'Instalación completa' as resultado;
