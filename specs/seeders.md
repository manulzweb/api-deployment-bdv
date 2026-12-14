# Especificación del seed de Beca de tu Vida

Estado: ✅ implementado (`prisma/seed.ts`, ejecutar con `SEED_PASSWORD=... npm run seed`).

## 1. Ejecución

La base de datos se puebla con un solo comando:

`npm run seed`

## 2. Datos iniciales

El seed debe crear al menos:

- 1 usuario `ADMIN`.
- 1 usuario `SUPERVISOR`.
- 2 IES: una `ACTIVE` y una `DRAFT`.
- 2 usuarios `IES_OPERATOR`, uno por IES.
- 2 usuarios `STUDENT` de la IES activa, con su `studentId`.
- 1 periodo académico `OPEN` y 1 `SCHEDULED`.

Las contraseñas se crean con el cifrado de better-auth y se leen de variables de entorno; nunca se escriben en el código.

## 3. Idempotencia

Ejecutarlo varias veces no duplica registros: usa identificadores estables o claves de negocio (correo, NIT, código de periodo) con inserción o actualización.

## 4. Integridad

- Todo `iesId` y `studentId` apunta a un registro existente.
- Los datos respetan las restricciones de la base de datos.
- El seed no escribe en `audit_logs`.
