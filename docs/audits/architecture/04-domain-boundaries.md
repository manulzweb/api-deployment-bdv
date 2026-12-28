# 4. Dominios

| Dominio      | Módulos                                          | Es dueño de                           |
| ------------ | ------------------------------------------------ | ------------------------------------- |
| Identidad    | `auth`, `users`, `sessions`, `password-recovery` | Cuentas, roles y sesiones             |
| Institución  | `ies`, `programs`                                | Universidades y programas             |
| Calendario   | `academic-periods`                               | Apertura, cierre y prórrogas          |
| Calificación | `grading-models`                                 | Modelos, versiones y asignación       |
| Seguimiento  | `academic-tracking`                              | Fichas, cortes y nota final           |
| Progresión   | `promotions`                                     | Elegibilidad, excepciones y promoción |
| Estudiantes  | `beneficiaries`                                  | Estado y semestre                     |
| Bienestar    | `wellbeing`, `self-reports`                      | Indicadores y autorreportes           |
| Riesgo       | `risk`, `alert-actions`, `notifications`         | Niveles, alertas y tareas             |
| Condonación  | `condonation-plans`, `evidences`                 | Planes y evidencias                   |
| Consulta     | `dashboard`, `reports`                           | Ninguna regla propia                  |

La dirección es correcta: calificación, seguimiento y promoción, en ese orden. **No conviene fusionarlos ni dividirlos.**

## Reglas mal ubicadas o repetidas

- «Modelo vigente» se resuelve en cuatro sitios. No se halló ningún resultado distinto, salvo que el trigger ignora la fecha final (F-DB-002).
- Abrir el plan de mejora y conservar un ajuste manual se deciden dentro de un DAO.
- Los controladores revisados delegan; no tienen reglas de negocio.
- Repetir reglas en TypeScript y en triggers es deliberado: el servicio explica y la base protege.

## Eventos

| Evento                                                                                              | Suscriptor              | Si falla                          |
| --------------------------------------------------------------------------------------------------- | ----------------------- | --------------------------------- |
| Periodo abierto                                                                                     | Fichas y avisos         | Solo log; ARCH-003                |
| Periodo cerrado, universidad cerrada                                                                | Evaluación de promoción | Solo log; se puede repetir a mano |
| Beneficiario registrado o con otro estado                                                           | Fichas                  | Solo log                          |
| Ficha actualizada, ficha con otro estado, modelo asignado, autorreporte enviado, bienestar cambiado | **Ninguno**             | ARCH-034                          |

Hallazgos: ARCH-003, 004, 005, 006, 018, 025, 027 y 034.
