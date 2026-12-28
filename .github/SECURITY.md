# Seguridad

## Cómo avisar de un fallo

No abras un issue ni un PR con los detalles. Comunícanoslo por privado, con:

- qué se puede hacer y qué datos o rutas afecta;
- los pasos para reproducirlo;
- la versión o el commit.

Si se filtró un secreto (contraseña, token o clave), avisa de inmediato: primero se cambia y después se limpia el historial.

## Versiones con soporte

Solo la última versión publicada recibe correcciones de seguridad.

## Controles automáticos

Cada PR pasa por Gitleaks (secretos), Trivy (dependencias, Dockerfile e imagen) y CodeQL (código). Las reglas de seguridad del proyecto están en [specs/security.md](../specs/security.md).
