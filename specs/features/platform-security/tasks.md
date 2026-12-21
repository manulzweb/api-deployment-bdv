# Tareas y decisiones

## Commit 1: hallazgos de la auditoría

Hecho: H-01, H-02, H-03, H-04, H-05, H-06, H-07, H-10, H-12, H-13 y H-14.

## Commit 2: Redis

Pendiente.

## Decisiones tomadas al implementar

- El bloqueo por correo permite que alguien bloquee la cuenta de otra persona 5 minutos. Se acepta: es
  el costo del límite pedido.
- IPv6 se escribe de forma canónica; no se agrupa por prefijo.
- El frontend recibe `415` si envía el login como formulario y `429` al superar los límites.

## Desviaciones y pendientes

- H-09 (auditoría en la transacción): los módulos de negocio ya auditan dentro de su transacción. La
  gestión de usuarios sigue auditando después: escribe con el adaptador de better-auth, cuya transacción
  no incluye escrituras de Prisma. Resolverlo exige reescribir ese DAO.
- H-08 (CI sin ejecutar): depende del administrador de la organización.
- H-11 (quién lee los modelos de calificación): falta la decisión funcional.
