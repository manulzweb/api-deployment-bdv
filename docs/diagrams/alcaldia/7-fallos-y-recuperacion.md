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
  f7["Se pierden los datos<br/>o los archivos"] --> r7["PENDIENTE<br/>No hay copias automáticas<br/>ni un plan de restauración"]:::pend

  classDef pend stroke-dasharray: 6 4,stroke-width:2px
```

| Falla            | Detalle                                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Memoria rápida   | El límite de intentos de inicio de sesión pasa a la base de datos, así que la protección se mantiene.                                   |
| Correo           | Afecta invitaciones, recuperación de contraseña, alertas y recordatorios. El reporte sigue disponible en la plataforma aunque no avise. |
| Plataforma       | El archivo de Docker del repositorio no la reinicia sola. En producción debe hacerlo el servidor.                                       |
| Pérdida de datos | Existe una guía para copiar a mano los archivos de evidencias. No hay procedimiento para la base de datos.                              |

**Pendiente, y conviene resolverlo antes de operar con datos reales:** copias automáticas de la base de datos y de los archivos, dónde se guardan, cada cuánto se prueban y en cuánto tiempo debe volver el servicio.
