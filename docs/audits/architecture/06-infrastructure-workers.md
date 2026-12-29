# 6. Infraestructura y procesos

| Si cae     | API                                       | Worker                                    |
| ---------- | ----------------------------------------- | ----------------------------------------- |
| Redis      | Funciona, más lenta; límites con respaldo | No trabaja; se recupera solo al volver    |
| PostgreSQL | `/health/ready` da 503                    | Las tareas fallan y se retoman            |
| SMTP       | Las invitaciones retienen una conexión    | Se pierden avisos; el reporte queda listo |

## Qué funciona

- El trabajo pendiente vive en PostgreSQL; Redis solo lo reparte.
- Tareas repetibles, con intentos limitados y sin duplicados.
- Reportes con memoria acotada: 500 filas por lectura y un máximo de 100.000.
- Contenedores de solo lectura y con límites; el worker no recibe claves de sesión.

## Qué hay que corregir

ARCH-007 (copias), ARCH-008 (errores del worker), ARCH-014 (correo) y ARCH-030 (parada).

**Worker que no se cerraba sin Redis:** al cerrar espera a los trabajadores antes de destruir una conexión que reintenta sin fin (`background-worker.service.ts:87`). Docker lo mata al minuto y no se pierde trabajo. Causa hallada leyendo el código; no se ha corregido.

## Varias instancias

- **Dos workers en el mismo servidor:** nada en el código lo impide.
- **Dos API:** lo impiden el puerto fijo y, entre servidores, los archivos en disco local. Hoy no hace falta.

## Copias y recuperación

Una copia que nunca se ha restaurado no demuestra que se pueda recuperar el servicio. Hace falta un ensayo y dos objetivos acordados con la entidad: RPO, los datos que se aceptan perder, y RTO, el tiempo máximo sin servicio. Con una copia diaria, el RPO es de hasta 24 horas.

## Qué vigilar primero

Copias fallidas, worker detenido, correos perdidos, tareas de riesgo aparcadas y disco lleno. Basta un script periódico que avise por un canal distinto del correo del sistema (4-6 h). Una plataforma de métricas todavía no se justifica.
