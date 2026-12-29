# 5. Persistencia y universidades

## Qué funciona

- El esquema sale solo de `public.ies` y se valida; no se encontró inyección SQL.
- Un único grupo de 10 conexiones, que no crece con las universidades.
- Auditoría y riesgo se guardan con el cambio en los flujos de seguimiento, autorreportes y promoción.
- Promociones por lotes de 25 que se pueden reanudar; reportes con cursor.
- La API no puede cambiar la estructura de la base.

## Qué hay que corregir

| Tema                                         | Hallazgo           |
| -------------------------------------------- | ------------------ |
| Vistas recreadas cada 10 s                   | ARCH-001           |
| Vistas ausentes para todas las universidades | ARCH-002           |
| Bloqueos incompletos                         | ARCH-012, ARCH-027 |
| Transacciones sin tipo                       | ARCH-019           |
| Límites sin medir                            | ARCH-013           |
| Segunda conexión dentro de una transacción   | ARCH-026           |
| Búsqueda por id en todos los esquemas        | ARCH-031           |

## Datos incompletos

Apartar una universidad con una migración fallida mantiene el servicio para las demás, pero **no debe ocultar el hueco**. Los listados, el panel y los reportes tienen que indicar qué universidad falta, y su cierre de periodo debe quedar bloqueado hasta repararla (ARCH-002).

## Cómo tipar las transacciones

```ts
declare const kind: unique symbol;
export interface PublicTransaction {
  readonly [kind]: 'public';
}
export interface TenantTransaction {
  readonly [kind]: 'tenant';
}
export type AnyTransaction = PublicTransaction | TenantTransaction;
```

Cada ejecutor devuelve su tipo y las conversiones quedan solo en `database/`. No cambia nada en ejecución y se puede hacer módulo a módulo.

No se recomienda ahora: RLS, un índice global de identificadores, vistas materializadas ni unir los esquemas.
