# Especificación de la documentación del código

## Objetivo

Definir cómo se documentan el código y la API de Beca de tu Vida con JSDoc, Swagger y los esquemas Zod, sin comentarios redundantes.

## 1. Idioma y convenciones

- Código, comentarios, JSDoc, mensajes de error y textos de Swagger en inglés.
- Documentación del proyecto (`docs/`, `specs/`, changelog, README) en español.
- JSDoc en clases, métodos e interfaces cuando aporta contexto.
- Explicar intención, reglas de negocio, restricciones y efectos secundarios; no repetir el código.
- Actualizar la documentación cuando cambia el comportamiento.
- Nunca dejar documentación desactualizada o engañosa.

## 2. JSDoc

Usar `@param`, `@returns`, `@throws`, `@example` y `@deprecated` solo cuando TypeScript no lo dice ya.

Documentar las reglas de negocio importantes cuando no se deducen de la implementación (por ejemplo, la referencia a la sección del diseño funcional).

## 3. Swagger

Los controladores usan:

- `@ApiTags()` para agrupar rutas (los tags se declaran en `src/config/swagger.config.ts`).
- `@ApiOperation()` con `summary` y `description`.
- `@ApiResponse()` con `standardSchema` para el cuerpo de la respuesta.
- `@ApiBearerAuth()` en rutas privadas.
- Las respuestas de error relevantes: `400`, `401`, `403`, `404`, `409`.

Los códigos y esquemas documentados deben coincidir con la implementación y con `specs/api.md`.

## 4. Esquemas Zod como contrato

- Los cuerpos, parámetros y consultas se declaran con `{ schema }` en los decoradores de Nest; el `StandardSchemaValidationPipe` global valida y Swagger documenta con el mismo esquema.
- Los ejemplos y descripciones van en `.meta({ example, description })`.
- Las respuestas se describen con su esquema Zod de respuesta.
- No se duplica una regla de validación solo para documentarla.

## 5. Contrato OpenAPI

- `npm run openapi:generate` escribe `docs/api/openapi.json`.
- `npm run openapi:lint` lo valida con Spectral sin advertencias.
- CI falla si `docs/api/openapi.json` no coincide con el código.

## 6. Comentarios

Solo para comportamiento no evidente, restricciones de negocio, limitaciones técnicas o decisiones difíciles de entender de otro modo.

## 7. Criterios de aceptación

- Las rutas están documentadas en Swagger con sus respuestas y permisos.
- Los esquemas generados representan campos obligatorios, opcionales, enums y objetos anidados.
- `docs/api/openapi.json` está al día y pasa Spectral.
- No hay comentarios redundantes, desactualizados ni contradictorios.
