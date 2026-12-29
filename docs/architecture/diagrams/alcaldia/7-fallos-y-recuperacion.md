# 7. Fallos y recuperación

Qué pasa si se cae una pieza.

```mermaid
flowchart LR
  f1["Falla la memoria rápida<br/>(Redis)"] --> r1["El servicio sigue.<br/>Usa la base de datos y va más lento"]
  f2["Falla el correo"] --> r2["El servicio sigue.<br/>El aviso perdido no se reenvía solo"]
  f3["Falla un cálculo de riesgo"] --> r3["Se reintenta hasta 5 veces"]
  f4["Falla un reporte"] --> r4["Se intenta hasta 3 veces.<br/>Después se avisa a quien lo pidió"]
  f5["Se detiene la plataforma"] --> r5["Sin servicio.<br/>Los trabajos en cola se retoman al volver"]
  f6["Falla la base de datos"] --> r6["Sin servicio<br/>hasta que vuelva"]
  f7["Se pierden los datos<br/>o los archivos"] --> r7["Se restaura la última copia.<br/>PENDIENTE: programarla<br/>y guardarla en otro equipo"]:::pend

  classDef pend stroke-dasharray: 6 4,stroke-width:2px
```

| Falla            | Detalle                                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Memoria rápida   | El límite de intentos de inicio de sesión pasa a la base de datos, así que la protección se mantiene.                                   |
| Correo           | Afecta invitaciones, recuperación de contraseña, alertas y recordatorios. El reporte sigue disponible en la plataforma aunque no avise. |
| Plataforma       | La instalación de producción la reinicia sola.                                                                                          |
| Pérdida de datos | Hay un procedimiento de copia y restauración de la base y los archivos. Se pierde lo registrado después de la última copia.             |

**Pendiente, y conviene resolverlo antes de operar con datos reales:** programar las copias en el servidor, definir en qué otro equipo se guardan, quién las revisa, cada cuánto se ensaya la restauración y en cuánto tiempo debe volver el servicio.
