# 16. Revisión independiente

Un octavo especialista intentó refutar los hallazgos abriendo de nuevo el código. No rechazó ninguno por falso, pero cambió prioridades. Otra comprobación directa confirmó los cuatro P1 de esa revisión.

## Cambios de prioridad del revisor

| Hallazgo                                                      | De  | A   | Motivo                                                                               |
| ------------------------------------------------------------- | --- | --- | ------------------------------------------------------------------------------------ |
| Cierre con estudiantes sin ficha                              | P1  | P2  | La regla estricta solo está en comentarios; se detecta al evaluar y se puede reabrir |
| Copias encadenadas                                            | P1  | P2  | Hace falta un segundo fallo; aun así va de las primeras                              |
| Errores ocultos del worker                                    | P1  | P2  | Conexión y tareas sí se registran; el trabajo no se pierde                           |
| Auditoría de usuarios                                         | P1  | P2  | Requiere un fallo entre dos operaciones seguidas                                     |
| Sin comprobaciones automáticas; importación sin pruebas       | P1  | P2  | Falta de control, no defecto presente                                                |
| Semestre antiguo, según pruebas                               | P2  | P1  | Unido al mismo hallazgo de dominio                                                   |
| Escrituras ajenas, montaje de módulos, autoaprobación y otros | P2  | P3  | Sin efecto erróneo hoy                                                               |

## Ajustes posteriores del equipo

Al leer el informe, el equipo cambió estas prioridades. La puntuación sigue en 73: mide el estado del código, no el orden de trabajo.

| Hallazgo                         | De  | A   | Motivo                                                    |
| -------------------------------- | --- | --- | --------------------------------------------------------- |
| ARCH-007, copias                 | P2  | P1  | Riesgo operativo: nunca se ha comprobado una recuperación |
| ARCH-015, comprobaciones         | P2  | P1  | Hace falta una línea base antes de cambiar código         |
| ARCH-008, worker                 | P2  | P1  | Si hay procesos académicos críticos activos               |
| ARCH-023, segundo factor         | P2  | P1  | Antes de una exposición amplia a producción               |
| ARCH-027, concurrencia al cerrar | P3  | P2  | Pendiente de reproducir                                   |

También corrigió el plan: las fichas deben recuperarse solas y no solo por lotes; los datos de una universidad apartada deben marcarse como incompletos; las comprobaciones automáticas van primero; la restauración necesita RPO y RTO; y las horas debían contar todo lo pendiente.

## Qué no se verificó

1. **Ejecución:** ARCH-001, 004, 006, 012 y 013 necesitan reproducirse o medirse. Solo ARCH-003 se midió.
2. **Diseño funcional:** no se comparó completo con el código.
3. **Pruebas existentes:** no se leyó el cuerpo de la mayoría de e2e e integración; algún hueco puede estar cubierto en parte.
4. **Despliegue real:** scripts, proxy, orden de arranque al actualizar y latencia de la base.
5. **Dependencias:** no se consultaron avisos de vulnerabilidades.
6. **better-auth:** no se sabe si puede compartir transacción con la auditoría.
7. **Los P3 y parte de los errores de documentación** se aceptan con la evidencia de su autor.

## Conclusión

**Completa como auditoría estática; no como validación de rendimiento, recuperación o conformidad funcional.**

No se modificó el repositorio: sin cambios de código, commits, PR, instalaciones ni migraciones.
