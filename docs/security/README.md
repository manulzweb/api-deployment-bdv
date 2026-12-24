# Seguridad de bdv-backend

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Documentación de seguridad obtenida por ingeniería inversa del código. No es una certificación ni afirma cumplimiento de ningún estándar; no se ha observado ningún despliegue. La política para avisar de fallos está en [`.github/SECURITY.md`](../../.github/SECURITY.md).

| Documento                                              | Contenido                                                |
| ------------------------------------------------------ | -------------------------------------------------------- |
| [authentication.md](authentication.md)                 | Credenciales, sesión, JWT, recuperación e invitación     |
| [authorization.md](authorization.md)                   | Capas de control, permisos, alcance, IDOR/BOLA           |
| [session-management.md](session-management.md)         | Ciclo de vida de sesión y token, cookies, CSRF, CORS     |
| [roles-permissions.md](roles-permissions.md)           | Matriz rol × permiso                                     |
| [endpoint-access-matrix.md](endpoint-access-matrix.md) | Las 132 operaciones y las rutas nativas `/api/auth/*`    |
| [security-controls.md](security-controls.md)           | Controles según OWASP ASVS, Top 10 y API Security Top 10 |
| [threat-model.md](threat-model.md)                     | STRIDE, superficie, límites de confianza, flujo de datos |
| [security-findings.md](security-findings.md)           | Inventario consolidado                                   |

Diagramas: [límites de confianza](../diagrams/tecnico/seguridad.md#límites-de-confianza), [sesión](../diagrams/tecnico/seguridad.md#sesión-inicio-renovación-y-cierre) y [filtros de una petición](../diagrams/tecnico/seguridad.md#filtros-de-una-petición).

## Lo principal

- **Base sólida:** autorización global denegada por defecto, rol leído de la base de datos, sesión comprobada en cada petición, alcance por IES y estudiante, entradas validadas con Zod, SQL parametrizado, almacenamiento privado de archivos.
- **Lo más urgente:** las rutas nativas `/api/auth/*` esquivan los controles de Nest (F-IAM-002, F-IAM-005, F-IAM-006); restablecer la contraseña no cierra sesiones (F-IAM-003); el login solo tiene el límite de 100 por segundo (F-IAM-004); los filtros de PDF y DOCX se eluden (F-CON-01, F-CON-02, F-SEC-01).
- **Funcional con efecto de seguridad:** el enlace de recuperación enviado por correo no funciona (F-IAM-001) y no hay forma de crear el primer ADMIN en producción (F-PLT-001).

## Cómo se verificó

- Lectura del código de arranque, configuración, guards, interceptores, autenticación, usuarios, correo, auditoría, almacenamiento, evidencias, acceso a datos, controladores (vía extracción de sus decoradores y cuerpos), Dockerfile, Compose y workflows.
- Reproducciones en copias fuera del repositorio: better-auth 1.7.30 con adaptador en memoria (enlace de recuperación, rutas nativas, sesiones, rate limit), `checkPdf` y `checkOpenXml`, y la API de pruebas (`TestApi`) para el throttler.
- **No verificado:** despliegue real (TLS, proxy, red, cifrado en reposo, copias), PostgreSQL real (bloqueos y carreras son análisis estático), tiempos de respuesta para enumeración, vulnerabilidades de dependencias (no se ejecutó ningún escáner).
