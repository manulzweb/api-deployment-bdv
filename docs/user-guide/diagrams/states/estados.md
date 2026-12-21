# Estados

## Beneficiario (lo que se puede hacer en pantalla)

```mermaid
stateDiagram-v2
  [*] --> Activo
  Activo --> Aplazado
  Activo --> Congelado
  Activo --> Condonado
  Activo --> Retirado
```

Desde la aplicación no se puede reactivar a un becario.

## Institución

```mermaid
stateDiagram-v2
  [*] --> Borrador
  Borrador --> Activa
  Activa --> Borrador
  Activa --> Inactiva
  Inactiva --> Activa
  Borrador --> Inactiva
  Inactiva --> Borrador
```

Para quedar Activa necesita un modelo publicado.

## Programa

```mermaid
stateDiagram-v2
  [*] --> Activo
  Activo --> Inactivo: Desactivar programa
  Inactivo --> Activo: Activar programa
```

## Plantilla de modelo

```mermaid
stateDiagram-v2
  [*] --> Borrador
  Borrador --> Publicada: Publicar versión
```

Existe la etiqueta «Archivada», pero no hay botón para archivar.

## Periodo académico

```mermaid
stateDiagram-v2
  [*] --> Programado
  Programado --> Abierto: Abrir periodo
  Abierto --> Cerrado: Cerrar periodo
  Cerrado --> Abierto: Reabrir periodo
```

## Cierre por institución

```mermaid
stateDiagram-v2
  [*] --> Abierto
  Abierto --> CierrePendiente: Solicitar cierre
  CierrePendiente --> Cerrado: Aprobar
  CierrePendiente --> Abierto: Rechazar
  state "Cierre pendiente" as CierrePendiente
```

## Cuenta del personal

```mermaid
stateDiagram-v2
  [*] --> Activo
  Activo --> Inactivo: Desactivar
  Inactivo --> Activo: Activar
```

## Plan de condonación (el trámite no funciona actualmente)

El listado muestra estos estados, pero no es posible cambiarlos desde la aplicación.

```mermaid
stateDiagram-v2
  [*] --> Borrador
  Borrador --> EnRevision
  EnRevision --> Aprobado
  EnRevision --> Rechazado
  Rechazado --> EnRevision
  Aprobado --> EnEjecucion
  EnEjecucion --> InformePresentado
  InformePresentado --> Cumplido
  InformePresentado --> Parcial
  InformePresentado --> Incumplido
  state "En revisión" as EnRevision
  state "En ejecución" as EnEjecucion
  state "Informe presentado" as InformePresentado
```
