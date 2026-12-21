# Identidad y acceso

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Autentica usuarios, controla permisos y alcance, gestiona cuentas, correo y bitácora.

## Qué incluye

- Inicio de sesión, renovación y cierre (`/auth`), recuperación de contraseña.
- Usuarios de la Secretaría y operadores (`/users`, permiso `users:manage`).
- Consulta de bitácora (`GET /audit-entries`, `audit-log:view`).
- Envío de correo por SMTP (módulo `mail`).

## Límites conocidos

- No existe el rol de solo lectura del diseño.
- Ningún script crea el primer administrador en producción (el seed es de desarrollo y pruebas).

## Documentación detallada

- [Funcionalidades](../../features/identity-access/)
- [Casos de uso](../../use-cases/identity-access/)
- [API](../../api/identity-access.md)
- [Diagrama de casos de uso](../../diagrams/use-cases/identity-access.puml)

[Volver a la visión general](../overview.md)
