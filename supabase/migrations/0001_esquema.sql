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
