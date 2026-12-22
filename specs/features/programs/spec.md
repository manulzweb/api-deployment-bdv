# Especificación de programas académicos (HU-02)

## Requisitos

- El ADMIN registra los programas de una IES con nombre, duración en semestres (1 a 20) y jornada (`DAY`, `NIGHT`, `MIXED`, `VIRTUAL`).
- Un programa es único por IES, nombre (sin distinguir mayúsculas) y jornada.
- Un programa nuevo queda activo. El ADMIN lo desactiva o reactiva con motivo opcional; no se borra.
- El ADMIN edita nombre, duración o jornada; el `reason` queda en la bitácora. La IES no cambia.
- Un operador solo ve los programas de su IES; un estudiante recibe una lista vacía.
- El listado y el detalle muestran los beneficiarios de cada programa; los totales muestran programas activos, inactivos y beneficiarios vinculados.
- El selector en cascada del front usa `GET /api/v1/programs?iesId=<id>&active=true`.
- Alta, edición y cambio de estado escriben en `audit_logs` (`CREATE`, `UPDATE`, `STATUS_CHANGE`, entidad `program`) en la misma transacción, con el valor anterior y el nuevo.

## Criterios de aceptación

- IES inexistente al crear: `404`.
- Nombre y jornada repetidos en la IES: `409`.
- Cambiar al estado que ya tiene: `409`.
- Programa inexistente o de otra IES: `404`.
- Operador o estudiante que crea o edita: `403`.
