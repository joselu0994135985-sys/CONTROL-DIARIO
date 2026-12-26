# Control Financiero: puesta en marcha

Necesitás una cuenta en Supabase, GitHub y Vercel. No hace falta instalar nada en la computadora.

## 1. Base de datos

1. Creá un proyecto nuevo: https://supabase.com/dashboard/new
   Usá uno exclusivo para esta app.
2. Abrí https://supabase.com/dashboard/project/_/sql/new y pegá **todo** el contenido de `supabase/instalar/instalar.sql`. Tocá **Run**. Tiene que decir "Instalación completa".
3. Creá tu usuario en https://supabase.com/dashboard/project/_/auth/users con **Add user → Create new user** y marcá **Auto Confirm User**.
   **El primer usuario queda como administrador**, así que creá el tuyo primero.
4. En https://supabase.com/dashboard/project/_/auth/providers desactivá **Allow new users to sign up**.
5. Copiá la URL del proyecto y la clave **publishable** (o **anon**) desde https://supabase.com/dashboard/project/_/settings/api-keys
   No uses la clave **secret** ni **service_role**.

## 2. Clave para leer facturas (opcional)

Creala en https://platform.claude.com/settings/keys. Es un servicio pago aparte, por uso. Sin esta clave funciona todo menos el escaneo automático.

## 3. Código

1. Creá un repositorio **privado**: https://github.com/new
2. Subí el contenido de esta carpeta (no la carpeta en sí) con **uploading an existing file**.

## 4. Publicar

1. Importá el repositorio en https://vercel.com/new
2. Antes de **Deploy**, cargá en **Environment Variables**:

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto |
| `NEXT_PUBLIC_SUPABASE_KEY` | clave publishable o anon |
| `ANTHROPIC_API_KEY` | clave del paso 2 |

3. Abrí la dirección que te da Vercel e ingresá con tu usuario.

## 5. Instalar en el iPhone

Abrí la dirección en Safari, tocá **Compartir → Agregar a inicio**.

## 6. Primeros pasos en la app

1. Cargá la cotización del dólar (arriba a la derecha en Inicio).
2. En Ajustes, agregá las cuentas de destino de Carli.
3. Si ya le debés a Carli, HH o MZ, registrá esos retiros con su fecha real para arrancar con el saldo correcto.

## Usarla en tu computadora (para desarrollar)

Con Node 20.9 o superior: copiá `.env.example` como `.env.local`, completalo y ejecutá `npm install` y `npm run dev`.

## Copias de seguridad

Descargá cada mes el balance y las cuentas en Excel. Revisá qué respaldos incluye tu plan en https://supabase.com/dashboard/project/_/database/backups/scheduled

## Planes y costos (revisado el 24/12/2026)

- **Vercel:** el plan gratuito es solo para uso personal no comercial; para el negocio corresponde el plan Pro: https://vercel.com/pricing
- **Supabase gratis:** 1 GB de archivos, no incluye copias de seguridad y pausa el proyecto tras una semana sin uso: https://supabase.com/pricing
