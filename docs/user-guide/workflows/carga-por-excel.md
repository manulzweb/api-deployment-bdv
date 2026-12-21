# Carga de beneficiarios desde Excel

**Quién inicia:** Administrador u Operador IES, en **Beneficiarios**, botón **Cargar Excel**.

1. Pulse **Descargar plantilla** y complétela. Columnas: Nombre completo, Número de documento, Correo electrónico, Teléfono, Colegio de procedencia, NIT de la IES, ID del programa, Semestre actual, Fecha de ingreso y Año de cohorte.
2. Cargue el archivo. La aplicación lo valida sin guardar nada.
3. Si hay errores, revise la tabla **Fila / Columna / Error**, corrija y vuelva a cargar.
4. Pulse **Importar N beneficiarios** y confirme en **Importar beneficiarios?**.

Límites: máximo 1.000 filas y 2 MB, solo archivos .xlsx.

**Sobre «ID del programa»:** no sirve escribir el nombre del programa. Se necesita un identificador interno que la aplicación no muestra como dato. Solo aparece en la dirección del navegador (después de `programId=`) al pulsar el enlace «N beneficiarios» en la tabla de programas de la institución.

```mermaid
flowchart LR
  subgraph Personal[Administrador u Operador IES]
    A[Descargar plantilla] --> B[Completar y cargar]
    D[Confirmar importación]
  end
  subgraph Aplicación
    V{Validación sin guardar}
    E[Tabla de errores]
    I[Beneficiarios importados]
  end
  B --> V
  V -- Con errores --> E --> B
  V -- Correcto --> D --> I
```
