# Arquitectura

```
iPhone / computadora (Next.js, React, TypeScript, Tailwind, instalable como PWA)
   │  sesión de Supabase Auth
   ├──► PostgreSQL: lectura con RLS, escritura solo por funciones
   ├──► Storage: depósito privado "comprobantes", enlaces de 10 minutos
   └──► /api/escanear (servidor) ──► Claude lee la factura y devuelve un borrador
```

## Tablas

| Área | Tablas |
|---|---|
| Acceso | `usuarios` |
| Compras | `proveedores`, `compras`, `detalle_compras`, `facturas` |
| Carli | `movimientos_carli`, `transferencias_carli`, `bancos`, `cuentas_bancarias` |
| HH / MZ | `proveedores_credito`, `retiros_credito`, `detalle_retiros_credito`, `pagos_credito`, `comprobantes_credito` |
| Gastos | `gastos_local`, `categorias_gastos` |
| Comunes | `comprobantes`, `cotizaciones`, `cierres_diarios`, `cierres_mensuales`, `historial_modificaciones`, `configuraciones` |

`configuraciones` queda creada para ajustes futuros; hoy ninguna pantalla la usa.

## Decisiones de cálculo

1. **Importes en NUMERIC.** Los totales los calcula la base, no la pantalla. Guaraníes sin decimales.
2. **La deuda de HH y MZ queda fija en guaraníes** a la cotización del retiro.
   - Pago en Gs.: descuenta esos guaraníes.
   - Pago en USD de una deuda en USD: descuenta esos dólares a la cotización del retiro. También se guarda lo desembolsado a la cotización del día del pago.
   - Pago en USD de una deuda en Gs.: descuenta a la cotización del pago.
3. **Carli:** solo lo *utilizado* genera deuda. Lo *recibido* es informativo. Las compras no tocan esta cuenta.
4. **Sin doble conteo:** devoluciones y pagos nunca suman como gasto. Un retiro marcado "También cargué esto en Compras" no se suma otra vez en la mercadería del mes.
5. **Cada movimiento cuenta en su fecha.** Retiro de diciembre y pago de enero: cada uno en su mes, y el saldo de diciembre sigue pendiente.
6. **Un solo cálculo:** la función `informe(desde, hasta)` alimenta inicio, balance, cierres y exportaciones.

## Seguridad

- RLS en todas las tablas. Sin sesión no se lee nada; un usuario nuevo no ve nada hasta que el administrador lo habilita.
- Nadie puede escribir directo en las tablas de movimientos ni borrar. Se anula, con motivo, y queda en el historial.
- Cada formulario lleva una clave única: tocar dos veces no duplica.
- Los pagos simultáneos del mismo dispositivo se ordenan con un bloqueo de fila; no se puede pagar de más.
- Día cerrado: solo un administrador lo corrige, con motivo. La foto del cierre no cambia.

## Pruebas

- `npm run probar`: lectura y formato de importes.
- `pruebas/calculos.sql`: 48 pruebas de cálculos y permisos. Son para una base de prueba con un administrador y un operador; terminan en `rollback`.
