# Diagramas

Son 20, en dos niveles. Todos están en [Mermaid](https://mermaid.js.org/) y GitHub los dibuja solo.

## Para la Alcaldía

Sin términos técnicos. Una página por tema.

| Diagrama                                                                          | Qué responde                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------ |
| [1. Contexto del sistema](alcaldia/1-contexto.md)                                 | Quién lo usa y con qué se conecta                |
| [2. Casos de uso por rol](alcaldia/2-casos-de-uso.md)                             | Qué puede hacer cada persona                     |
| [3. Ciclo completo de la beca](alcaldia/3-ciclo-de-la-beca.md)                    | Cómo avanza un beneficiario hasta la condonación |
| [4. Quién decide y qué queda registrado](alcaldia/4-decisiones-y-registro.md)     | Quién aprueba cada paso y qué guarda la bitácora |
| [5. Recorrido de los datos personales](alcaldia/5-datos-personales.md)            | Dónde están, quién los ve y cuándo se borran     |
| [6. Separación entre instituciones](alcaldia/6-separacion-entre-instituciones.md) | Por qué una institución no ve los datos de otra  |
| [7. Fallos y recuperación](alcaldia/7-fallos-y-recuperacion.md)                   | Qué pasa si se cae una pieza                     |

Lo que aparece como **pendiente** no existe todavía en el sistema.

## Técnicos

| Documento                                     | Diagramas                                              |
| --------------------------------------------- | ------------------------------------------------------ |
| [Arquitectura](tecnico/arquitectura.md)       | Contenedores, módulos, capas y eventos con workers     |
| [Seguridad](tecnico/seguridad.md)             | Límites de confianza, sesión y filtros de una petición |
| [Tenants y datos](tecnico/tenants-y-datos.md) | Creación de una IES, migraciones y entidades           |
| [Reglas de negocio](tecnico/reglas.md)        | Estados, riesgo y promoción                            |
| [Infraestructura](tecnico/infraestructura.md) | CI y despliegue                                        |

## Antes de añadir otro

Actualiza uno de estos 20 si el tema ya está. Un diagrama nuevo se justifica si explica algo que no se ve leyendo el código, como un flujo entre varios módulos o una decisión.

Para verlos juntos y comprobar que no tienen errores:

```sh
cd docs
npm install
npm run diagramas    # http://127.0.0.1:4173, botón "Validar todos"
```
