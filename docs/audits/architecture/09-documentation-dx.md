# 9. Documentación y experiencia de desarrollo

- **Cobertura alta, exactitud baja:** casi todo está descrito, pero varias páginas contradicen el código (ARCH-021).
- **Registro de deuda desactualizado:** F-IAM-001, F-IAM-003, F-IAM-004, F-CON-03 y F-PLT-014 figuran abiertos y ya están corregidos.
- **Arranque con Docker:** claro sobre el papel; no se ejecutó en esta auditoría. **Sin Docker:** falta la dirección de Redis (ARCH-035).
- **Trabajo con IA:** un único archivo de reglas, apoyado por comprobaciones. **No conviene un `AGENTS.md` por módulo:** repetiría las especificaciones.

## Qué hacer con cada documento

| Documento                                             | Acción                      | Qué se perdería                         |
| ----------------------------------------------------- | --------------------------- | --------------------------------------- |
| `specs/implementation-plan.md`                        | Borrar                      | Historia de fases, que sigue en Git     |
| `specs/api.md`                                        | Mover convenciones y borrar | Ejemplos a mano, algunos erróneos       |
| `docs/development/contributing.md`                    | Unir con `CONTRIBUTING.md`  | Nada propio                             |
| Visor de Mermaid                                      | Borrar si nadie lo usa      | Comprobación local de sintaxis          |
| 47 changelogs sin publicar                            | Unir en la próxima versión  | El motivo por rama, que sigue en los PR |
| ADR, `specs/features`, `deploy/README.md`, `setup.md` | Conservar                   | -                                       |

Regla propuesta: cada dato con un solo dueño. Contrato en OpenAPI, regla en la especificación de su función, variables en `.env.example` y decisiones en los ADR.
