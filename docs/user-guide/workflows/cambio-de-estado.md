# Cambio de estado de un beneficiario

**Quién inicia:** Administrador u Operador IES.

1. En **Beneficiarios**, abra la ficha y pulse **Cambiar estado**.
2. Elija **Nuevo estado**, **Fecha efectiva** y escriba el **Motivo** (obligatorio).
3. Pulse **Cambiar estado**; con Condonado o Retirado confirme además. El becario sale de **Beneficiarios** y pasa a consultarse en **Estudiantes**.

Desde la aplicación **no se puede reactivar** a un becario. Revise bien antes de confirmar.

| Estado nuevo | Se puede elegir en pantalla | Observación                                   |
| ------------ | --------------------------- | --------------------------------------------- |
| Aplazado     | Sí                          | No se puede volver a Activo desde la pantalla |
| Congelado    | Sí                          | No se puede volver a Activo desde la pantalla |
| Condonado    | Sí                          | Definitivo                                    |
| Retirado     | Sí                          | Definitivo                                    |

La etiqueta «Retirado» también se muestra para quien perdió el beneficio, y «Condonado» puede corresponder a más de una situación interna.

```mermaid
stateDiagram-v2
  [*] --> Activo
  Activo --> Aplazado
  Activo --> Congelado
  Activo --> Condonado
  Activo --> Retirado
  Condonado --> [*]
  Retirado --> [*]
  note right of Aplazado
    Sin acción en pantalla
    para volver a Activo
  end note
```
