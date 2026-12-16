# BECA DE TU VIDA

## Diseño funcional de la plataforma de seguimiento

**Modelo de calificación configurable por universidad, flujos operativos, MVP y roadmap**

- **Documento:** Especificación de flujos y lógica de negocio para la solución de software
- **Programa:** Beca de tu Vida - Secretaría Distrital de Educación de Barranquilla
- **Versión:** 1.0 (borrador para refinamiento de flujos)
- **Fecha:** 1 de diciembre de 2026
- **Base:** Documento _Modificaciones Beca de tu Vida_ (requerimientos de la plataforma actual)

---

## Contenido

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Diagnóstico de la situación actual](#2-diagnóstico-de-la-situación-actual)
   - [2.1 Hallazgos del documento de modificaciones](#21-hallazgos-del-documento-de-modificaciones)
   - [2.2 Causa raíz](#22-causa-raíz)
3. [Alcance y actores](#3-alcance-y-actores)
   - [3.1 Actores y roles](#31-actores-y-roles)
   - [3.2 Alcance funcional](#32-alcance-funcional)
4. [Modelo de calificación configurable](#4-modelo-de-calificación-configurable)
   - [4.1 Concepto: herencia de configuración](#41-concepto-herencia-de-configuración)
   - [4.2 Parámetros configurables de un modelo](#42-parámetros-configurables-de-un-modelo)
   - [4.3 Catálogo de modelos soportados](#43-catálogo-de-modelos-soportados)
   - [4.4 Biblioteca de fórmulas](#44-biblioteca-de-fórmulas)
   - [4.5 Ejemplo ilustrativo de tres IES](#45-ejemplo-ilustrativo-de-tres-ies)
   - [4.6 Reglas de herencia y versionado](#46-reglas-de-herencia-y-versionado)
5. [Visión general del flujo del programa](#5-visión-general-del-flujo-del-programa)
   - [5.1 Estados del estudiante](#51-estados-del-estudiante)
6. [Flujos detallados](#6-flujos-detallados)
   - [F1. Configuración de IES, programas y modelo de calificación](#f1-configuración-de-ies-programas-y-modelo-de-calificación)
   - [F2. Gestión del periodo académico](#f2-gestión-del-periodo-académico)
   - [F3. Alta y edición de estudiantes](#f3-alta-y-edición-de-estudiantes)
   - [F4. Registro de la ficha de seguimiento (cortes, asistencia, inglés)](#f4-registro-de-la-ficha-de-seguimiento-cortes-asistencia-inglés)
   - [F5. Cierre de periodo y consolidación](#f5-cierre-de-periodo-y-consolidación)
   - [F6. Promoción al siguiente semestre](#f6-promoción-al-siguiente-semestre)
   - [F7. Seguimiento de bienestar, proyecto de vida y entrevistas](#f7-seguimiento-de-bienestar-proyecto-de-vida-y-entrevistas)
   - [F8. Autorreportes del estudiante](#f8-autorreportes-del-estudiante)
   - [F9. Plan de condonación](#f9-plan-de-condonación)
   - [F10. Cargue de evidencias](#f10-cargue-de-evidencias)
   - [F11. Riesgo, alertas y seguimiento](#f11-riesgo-alertas-y-seguimiento)
   - [F12. Reportes y exportaciones](#f12-reportes-y-exportaciones)
7. [Vista integral del estudiante](#7-vista-integral-del-estudiante)
8. [Motor de riesgo y semáforo](#8-motor-de-riesgo-y-semáforo)
   - [8.1 Dimensiones e indicadores](#81-dimensiones-e-indicadores)
   - [8.2 Niveles del semáforo](#82-niveles-del-semáforo)
   - [8.3 Reglas configurables](#83-reglas-configurables)
9. [Estadísticas, dashboards y reportes](#9-estadísticas-dashboards-y-reportes)
   - [9.1 Dashboard general (Administrador)](#91-dashboard-general-administrador)
   - [9.2 Dashboard de la IES (Operador)](#92-dashboard-de-la-ies-operador)
   - [9.3 Reportes del sistema](#93-reportes-del-sistema)
   - [9.4 Reporte consolidado de cumplimiento del beneficiario](#94-reporte-consolidado-de-cumplimiento-del-beneficiario)
   - [9.5 Formato institucional de exportación](#95-formato-institucional-de-exportación)
10. [Modelo de datos conceptual](#10-modelo-de-datos-conceptual)
11. [Roles y permisos](#11-roles-y-permisos)
12. [Reglas de negocio transversales](#12-reglas-de-negocio-transversales)
13. [Escenarios y casos especiales](#13-escenarios-y-casos-especiales)
14. [MVP y roadmap](#14-mvp-y-roadmap)
    - [14.1 Objetivo del MVP](#141-objetivo-del-mvp)
    - [14.2 Alcance del MVP](#142-alcance-del-mvp)
    - [14.3 Fuera del MVP (siguientes fases)](#143-fuera-del-mvp-siguientes-fases)
    - [14.4 Criterios de aceptación del MVP](#144-criterios-de-aceptación-del-mvp)
    - [14.5 Secuencia de construcción sugerida](#145-secuencia-de-construcción-sugerida)
15. [Trazabilidad con el documento de modificaciones](#15-trazabilidad-con-el-documento-de-modificaciones)
16. [Puntos por definir para refinar los flujos](#16-puntos-por-definir-para-refinar-los-flujos)

---

## 1. Resumen ejecutivo

La plataforma actual registra las notas con un modelo que responde a una sola universidad: varios promedios acumulados ponderados por semestre. Las demás Instituciones de Educación Superior (IES) califican de otra forma (por cortes, ponderados, acumulados, porcentaje de avance, por asignatura con créditos, escalas distintas), por lo que los operadores adaptan o alteran los datos y se pierde la concordancia con las notas reales.

**Recomendación central:** reemplazar la ficha rígida por un **motor de modelos de calificación configurable**. Cada IES (y opcionalmente cada programa) define su propio modelo una sola vez: cuántos cortes tiene, cómo se pesan, si la nota ingresada es acumulada o ponderada, la escala, la nota mínima aprobatoria y las reglas de promoción. Cada estudiante hereda el modelo de su IES y programa; su ficha de seguimiento se genera con esa estructura y el operador solo captura los datos tal como los entrega la universidad. El sistema calcula la nota final, el estado académico, el riesgo y los indicadores de manera uniforme.

Este documento cubre:

1. El modelo de calificación flexible.
2. Los flujos de punta a punta del programa (configuración, alta de estudiantes, seguimiento por periodo, promoción de semestre, bienestar, autorreportes, plan de condonación con evidencias, riesgo y reportes).
3. Estadísticas y semáforos.
4. Modelo de datos y permisos.
5. El MVP y las fases siguientes.
6. La trazabilidad con cada punto del documento de modificaciones.

> **Principio de diseño:** _configuración sobre código_. Una nueva universidad, un nuevo tipo de calificación o una nueva regla de promoción debe poder crearse desde la interfaz de administración, sin intervención del equipo de desarrollo.

---

## 2. Diagnóstico de la situación actual

### 2.1 Hallazgos del documento de modificaciones

| Módulo                   | Situación actual                                                                                                                | Impacto                                                                      |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------- |
| **Ficha de seguimiento** | Registra varios promedios acumulados ponderados por semestre; modelo de una sola universidad.                                   | Los operadores alteran las notas; no hay concordancia con las notas reales.  |
| **Estudiante**           | El semestre cursado no se actualiza automáticamente; no existe promoción.                                                       | Datos desactualizados, riesgo y reportes por semestre poco confiables.       |
| **Entrevistas**          | Módulo existente pero sin uso.                                                                                                  | Pérdida de información cualitativa del caso de cada estudiante.              |
| **Plan de condonación**  | Texto libre; si el administrador rechaza, el operador no puede corregir; no se adjuntan soportes.                               | Reprocesos, informes sin evidencia, imposibilidad de verificar cumplimiento. |
| **Autorreportes**        | Se diligencian cualquier mes y varias veces por periodo.                                                                        | Tendencias distorsionadas y datos no comparables.                            |
| **Reportes / export**    | Export del plan de condonación limitado a 20 registros; exports sin encabezados ni formato; no hay consolidado de cumplimiento. | Imposible rendir cuentas de manera integral.                                 |
| **Riesgo**               | Semáforo por dimensiones, pero con un solo corte visible por fila.                                                              | Poca visibilidad de la tendencia del estudiante.                             |

### 2.2 Causa raíz

El problema académico no es de captura sino de modelado: la plataforma impone una estructura de notas y obliga a las IES a traducirla. La solución es invertir la relación: **la plataforma se adapta a la estructura de cada IES y normaliza internamente para poder comparar**.

---

## 3. Alcance y actores

### 3.1 Actores y roles

| Rol                                              | Descripción                                                                   | Responsabilidades principales                                                                                                                                                                                                                          |
| :----------------------------------------------- | :---------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Administrador**                                | Equipo de la Secretaría que supervisa la plataforma, tendrá el control total. | Configura IES, programas, periodos, catálogos y reglas globales; aprueba/rechaza planes de condonación; revisa riesgo; consulta y exporta reportes consolidados.                                                                                       |
| **Supervisor plataforma (Secretaría Educación)** | Equipo de la Secretaría que supervisa el programa Beca de tu Vida.            | Aprueba/rechaza planes de condonación; revisa riesgo; consulta y exporta reportes consolidados.                                                                                                                                                        |
| **Operador IES**                                 | Funcionario de la universidad asignado al programa.                           | Configura (si se le delega) el modelo de su IES; carga y edita estudiantes; registra seguimiento, asistencia, inglés y observaciones; registra entrevistas; propone y corrige planes; carga evidencias; ejecuta cierre de periodo y propone promoción. |
| **Estudiante / becario**                         | Beneficiario de la beca.                                                      | Diligencia autorreportes en las ventanas habilitadas; consulta su estado; carga evidencias de su plan de condonación y registra actividades.                                                                                                           |
| **Consulta / Auditor**                           | Perfil de solo lectura (opcional).                                            | Consulta dashboards y reportes sin modificar datos.                                                                                                                                                                                                    |

### 3.2 Alcance funcional

- Administración de IES, programas y periodos académicos.
- Motor configurable de modelos de calificación con herencia a los estudiantes.
- Gestión de estudiantes (alta individual y masiva, edición, estados, promoción de semestre).
- Ficha de seguimiento por periodo: cortes, asistencia, inglés, observaciones y consolidado.
- Seguimiento de bienestar y proyecto de vida, entrevistas y autorreportes.
- Plan de condonación con propuesta, revisión, corrección, ejecución, informe y evidencias.
- Motor de riesgo con semáforo por estudiante, programa, IES y cohorte.
- Dashboard, estadísticas y reportes exportables en formato institucional.
- Auditoría y bitácora de cambios.

---

## 4. Modelo de calificación configurable

### 4.1 Concepto: herencia de configuración

El modelo se define en tres niveles. Cada nivel hereda del superior y solo sobreescribe lo que necesita:

```
Secretaría (Administrador) [Crea y activa IES]
   └──► IES (Universidad) [Define cortes, escala y reglas]
           └──► Modelo de calificación (versionado) [Se publica y queda versionado]
                   └──► Programa (ajuste opcional) [Hereda por defecto; puede sobreescribir]
                           └──► Estudiante (hereda modelo) [Se asocia a IES y programa]
                                   └──► Ficha de seguimiento del periodo [Se genera con la estructura del modelo]
```

> **Regla clave:** la IES configura una vez; el estudiante nunca elige cómo se califica, solo registra datos dentro de la estructura heredada.

| Nivel                   | Qué define                                                                                                  | Quién lo gestiona                    |
| :---------------------- | :---------------------------------------------------------------------------------------------------------- | :----------------------------------- |
| **Plantilla global**    | Modelos base predefinidos (ver catálogo 4.3) y reglas por defecto.                                          | Administrador                        |
| **Modelo de la IES**    | Instancia de una plantilla ajustada a la IES: cortes, pesos, escala, mínimos, reglas de promoción.          | Administrador u Operador con permiso |
| **Ajuste por programa** | Excepciones cuando un programa califica distinto (p. ej. Medicina con rotaciones, ingeniería con créditos). | Administrador u Operador con permiso |
| **Estudiante**          | No configura. Hereda el modelo vigente de su IES/programa al momento de ingreso al periodo.                 | Sistema                              |

### 4.2 Parámetros configurables de un modelo

| Parámetro                           | Opciones                                                                                                                               | Ejemplo                            |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------- |
| **Periodicidad del periodo**        | Semestral, trimestral, cuatrimestral, anual.                                                                                           | Semestral                          |
| **Escala de calificación**          | Rango mínimo-máximo y decimales; numérica o cualitativa.                                                                               | $0.0 - 5.0$; $0 - 100$; A-F        |
| **Nota mínima aprobatoria**         | Valor en la escala de la IES.                                                                                                          | $3.0$                              |
| **Número de cortes**                | De 1 a 6 por periodo (requerimiento: 3 a 4).                                                                                           | 3 cortes + examen final            |
| **Nombre de cada corte**            | Libre.                                                                                                                                 | Primer corte, Segundo corte, Final |
| **Peso / porcentaje de cada corte** | Suma configurable a $100\%$.                                                                                                           | $30\% / 30\% / 40\%$               |
| **Tipo de nota por corte**          | Ponderada ($\text{nota del corte} \times \text{peso}$), acumulada (nota a la fecha), porcentaje de avance, o nota directa del periodo. | Acumulada                          |
| **Granularidad**                    | Una nota global por corte, o notas por asignatura (con créditos).                                                                      | Por asignatura con créditos        |
| **Regla de cálculo final**          | Fórmula seleccionable de la biblioteca (ver 4.4).                                                                                      | Promedio ponderado de cortes       |
| **Asignaturas perdidas**            | Se registra o no; máximo permitido.                                                                                                    | Máx. $1$                           |
| **Méritos académicos**              | Se registra o no; criterio.                                                                                                            | Sí/No                              |
| **Asistencia**                      | Obligatoria o no; porcentaje mínimo.                                                                                                   | $\ge 80\%$                         |
| **Módulo de inglés**                | No aplica / dentro del currículo / extracurricular obligatorio; escala propia.                                                         | Extracurricular, aprueba $\ge 3.5$ |
| **Reglas de promoción**             | Condiciones para pasar al siguiente semestre (ver 6).                                                                                  | Promedio $\ge 3.5$ y $0$ pérdidas  |
| **Reglas de riesgo**                | Umbrales por indicador (ver 8).                                                                                                        | Promedio $< 3.2 =$ riesgo alto     |

### 4.3 Catálogo de modelos soportados

Estos modelos cubren las formas de calificar mencionadas (por periodos, por ponderado, acumulado, porcentaje de avance) y sirven como punto de partida. Cualquier IES puede combinar variantes.

| Modelo                              | Cómo funciona                                                                                                           | Qué captura el operador                                           | Cuándo usarlo                                                             |
| :---------------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- | :------------------------------------------------------------------------ |
| **M1. Cortes ponderados**           | Cada corte tiene un peso; la nota final es la suma de $\text{nota} \times \text{peso}$.                                 | Nota de cada corte ($0-5$ por ejemplo).                           | IES que reportan cortes independientes ($30/30/40$).                      |
| **M2. Cortes acumulados**           | Cada corte entrega la nota acumulada a la fecha; la final es la última acumulada.                                       | Nota acumulada en cada corte.                                     | IES cuyo sistema muestra el acumulado en vez de la nota parcial.          |
| **M3. Porcentaje de avance**        | Cada corte indica qué $\%$ del periodo evaluado cubre y la nota sobre ese avance; el sistema proyecta la nota estimada. | $\%$ de avance evaluado y nota acumulada.                         | IES que informan avance parcial (p. ej. $60\%$ evaluado, nota $3.8$).     |
| **M4. Nota final única**            | Solo se reporta la nota definitiva del periodo.                                                                         | Nota definitiva.                                                  | IES que entregan una única nota por periodo.                              |
| **M5. Por asignatura con créditos** | Promedio ponderado por créditos de las asignaturas del periodo.                                                         | Asignatura, créditos, nota (o nota por corte de cada asignatura). | IES con registro detallado y programas por créditos.                      |
| **M6. Escala cualitativa / mixta**  | La nota se expresa en niveles (Superior, Alto, Básico, Bajo) o en otra escala; se convierte a la escala numérica.       | Nivel o nota según tabla de equivalencias.                        | IES con escalas no numéricas o programas con evaluación por competencias. |
| **M7. Personalizado**               | El Administrador compone cortes, pesos, escala y fórmula desde cero.                                                    | Según configuración.                                              | Casos no cubiertos por M1-M6.                                             |

### 4.4 Biblioteca de fórmulas

El sistema calcula siempre en la escala de la IES y además genera una nota normalizada ($0-100$) para comparar universidades en estadísticas y riesgo.

| Fórmula                                | Expresión                                                                                                                                             | Observación                                                  |
| :------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- |
| **Ponderado de cortes**                | $NF = \frac{\sum (nota_i \times peso_i)}{100}$                                                                                                        | Se calcula completa cuando todos los cortes están cargados.  |
| **Nota estimada con cortes parciales** | $NE = \frac{\sum (nota_i \times peso_i)}{\sum peso_i}$ _(solo cortes cargados)_                                                                       | Muestra el rendimiento a la fecha; se marca como «estimada». |
| **Acumulado**                          | $NF = \text{nota acumulada del último corte cargado}$                                                                                                 | Se valida que el $\%$ de avance sea creciente.               |
| **Porcentaje de avance**               | $NE = \text{nota acumulada} \div (\% \text{ avance} \div 100)$ cuando se desea proyectar sobre el total                                               | Configurable: proyectar o solo informar.                     |
| **Por créditos**                       | $NF = \frac{\sum (nota_a \times \text{créditos}_a)}{\sum \text{créditos}_a}$                                                                          | Aplica a M5.                                                 |
| **Normalización**                      | $Nota\_norm = \frac{nota - \text{mín\_escala}}{\text{máx\_escala} - \text{mín\_escala}} \times 100$                                                   | Permite comparar escalas distintas.                          |
| **Estado del periodo**                 | Aprobado si $NF \ge \text{mínima}$ y $\text{asignaturas perdidas} \le \text{máximo}$; en riesgo si $NE < \text{umbral}$; reprobado en caso contrario. | Parámetros por IES.                                          |

### 4.5 Ejemplo ilustrativo de tres IES

Los siguientes valores son ejemplos para refinar el diseño; los modelos reales deben levantarse con cada IES.

| Aspecto                       | IES A                             | IES B                           | IES C                               |
| :---------------------------- | :-------------------------------- | :------------------------------ | :---------------------------------- |
| **Modelo**                    | M1 cortes ponderados              | M2 cortes acumulados            | M5 por asignatura con créditos      |
| **Cortes**                    | $3$ ($30/30/40$)                  | $4$ (con $\%$ de avance)        | $3$ cortes por asignatura           |
| **Escala / mínima**           | $0-5 / 3.0$                       | $0-5 / 3.0$                     | $0-100 / 60$                        |
| **Lo que digita el operador** | Nota de cada corte                | Nota acumulada y $\%$ de avance | Asignaturas, créditos y notas       |
| **Resultado del sistema**     | Promedio final y nota normalizada | Última acumulada y proyección   | Promedio por créditos y normalizada |

> **Ejemplo de cálculo (IES A):** cortes $3.5$ ($30\%$), $4.0$ ($30\%$) y pendiente ($40\%$).
> $\text{Nota estimada} = \frac{(3.5 \times 30 + 4.0 \times 30)}{60} = 3.75$ (estimada).
> Al cargar el tercer corte $3.0$: $NF = \frac{(3.5 \times 30 + 4.0 \times 30 + 3.0 \times 40)}{100} = 3.45 \rightarrow \text{Aprobado}$.

### 4.6 Reglas de herencia y versionado

- **Herencia automática:** al crear o asociar un estudiante a una IES/programa, queda vinculado al modelo vigente; no se copia el modelo, se referencia una versión.
- **Versionado:** cada cambio al modelo crea una nueva versión con fecha de vigencia desde un periodo específico. Los periodos ya cerrados nunca se recalculan con la versión nueva.
- **Periodo abierto:** si el modelo cambia con un periodo abierto sin notas, la ficha se regenera; con notas ya cargadas, el sistema exige una decisión explícita (mantener versión anterior o migrar con revisión).
- **Cambio de IES o programa del estudiante:** hereda el modelo nuevo desde el siguiente periodo; el histórico conserva el modelo con el que se calificó.
- **Exportación y trazabilidad:** toda nota guarda la versión del modelo con la que se calculó.
- **Borrador y publicación:** el modelo se prueba en un simulador (se ingresan notas ficticias y se ve el resultado) antes de publicarse.

---

## 5. Visión general del flujo del programa

El ciclo se repite en cada periodo académico. Los módulos de bienestar, autorreportes, entrevistas y plan de condonación corren en paralelo y alimentan el riesgo.

```
1. Apertura del periodo ──► 2. Generación de fichas ──► 3. Registro de cortes, asistencia, inglés, obs. ──► 4. Validación automática ──► 5. Cierre de periodo (IES)
                                                                                                                                                 │
9. Nuevo periodo semestre + 1 ◄── 8. Decisión de promoción ◄── 7. Revisión de Secretaría ◄── 6. Cálculo de nota final y riesgo ◄─────────────────┘
```

- **Paralelo al ciclo:** autorreportes (mar, jun, sep, dic) · entrevistas · plan de condonación y evidencias · alertas de riesgo.
- **Si no cumple condiciones de promoción:** repite semestre · congelamiento · suspensión del beneficio · plan de mejora.

### 5.1 Estados del estudiante

| Estado                   | Descripción                                                            | Transiciones permitidas                                                           |
| :----------------------- | :--------------------------------------------------------------------- | :-------------------------------------------------------------------------------- |
| **Activo**               | Cursa normalmente con el beneficio vigente.                            | Congelado, Suspendido, Egresado, Retirado                                         |
| **Congelado / aplazado** | Pausa autorizada del programa; no se promueve ni se exige seguimiento. | Activo (con reactivación)                                                         |
| **Suspendido**           | Beneficio suspendido por incumplimiento (a la espera de decisión).     | Activo, Perdió beneficio                                                          |
| **Perdió beneficio**     | Terminó la relación por incumplimiento de condiciones.                 | Final (reversible solo por Administrador o Supervisor de Secretaría de educación) |
| **Retirado**             | Salida voluntaria o por la IES.                                        | Final                                                                             |
| **Egresado**             | Culminó el programa; entra a la fase de condonación final.             | Condonado                                                                         |
| **Condonado**            | El plan de condonación fue cumplido y cerrado.                         | Final                                                                             |

---

## 6. Flujos detallados

### F1. Configuración de IES, programas y modelo de calificación

**Objetivo:** dejar lista una universidad para recibir estudiantes y seguimientos.

| #   | Actor                    | Acción                                                                                                                                                  | Regla / resultado del sistema                                                               |
| :-- | :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------ |
| 1   | Administrador            | Crea la IES (nombre, NIT, contactos, estado) y sus programas (nombre, duración en semestres, jornada).                                                  | Valida unicidad; la IES queda en «Borrador».                                                |
| 2   | Administrador            | Crea usuarios Operador y los vincula a la IES (uno o varios).                                                                                           | Credenciales y rol; se limita la visibilidad a su IES.                                      |
| 3   | Administrador / Operador | Elige una plantilla (M1-M7) o inicia desde cero.                                                                                                        | El asistente sugiere parámetros por defecto.                                                |
| 4   | Administrador / Operador | Configura periodicidad, escala, mínima, número de cortes, nombre y peso de cada corte, tipo de nota, asistencia, inglés, méritos, asignaturas perdidas. | Valida que los pesos sumen $100\%$, escala coherente, mínima dentro de la escala.           |
| 5   | Administrador / Operador | Configura reglas de promoción y de riesgo (o acepta las globales).                                                                                      | Reglas almacenadas como parámetros, no como código.                                         |
| 6   | Administrador / Operador | Ejecuta el simulador con notas ficticias.                                                                                                               | Muestra cálculo, estado y riesgo esperados.                                                 |
| 7   | Administrador            | Revisa y publica el modelo (versión 1) con vigencia desde un periodo.                                                                                   | La IES pasa a «Activa»; se bloquea la edición de la versión publicada (solo se crea nueva). |
| 8   | Administrador            | Si un programa califica distinto, crea un ajuste por programa.                                                                                          | Los estudiantes de ese programa heredan el ajuste.                                          |

### F2. Gestión del periodo académico

| #   | Actor         | Acción                                                                                                                            | Regla / resultado del sistema                                                                                            |
| :-- | :------------ | :-------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| 1   | Administrador | Crea el periodo (p. ej. 2027-01): fechas de inicio y fin, ventanas de carga de cortes, ventana de autorreportes, fecha de cierre. | Estado «Programado».                                                                                                     |
| 2   | Administrador | Abre el periodo.                                                                                                                  | El sistema genera la ficha de cada estudiante activo con la estructura de su modelo (cortes vacíos, asistencia, inglés). |
| 3   | Sistema       | Notifica a operadores las fechas límite de cada corte.                                                                            | Correos y alertas en tablero.                                                                                            |
| 4   | Administrador | Puede ampliar plazos por IES (con motivo registrado).                                                                             | Bitácora.                                                                                                                |
| 5   | Administrador | Cierra el periodo para toda la plataforma o por IES.                                                                              | Bloquea ediciones salvo reapertura autorizada.                                                                           |

### F3. Alta y edición de estudiantes

| #   | Actor                    | Acción                                                                                                                                                                                                                       | Regla / resultado del sistema                                                                                 |
| :-- | :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| 1   | Operador                 | Registra al estudiante de forma individual (datos personales, documento, correo, teléfono, colegio de origen, IES, programa, fecha de ingreso, semestre actual, año de convocatoria) o por carga masiva con plantilla Excel. | Validación de documento duplicado, formato de correo y campos obligatorios; reporte de errores fila por fila. |
| 2   | Sistema                  | Asocia el modelo de calificación vigente de la IES/programa.                                                                                                                                                                 | El estudiante hereda la estructura; no se solicita configuración.                                             |
| 3   | Sistema                  | Crea usuario del estudiante y envía credenciales para autorreportes.                                                                                                                                                         | Rol Estudiante.                                                                                               |
| 4   | Operador                 | Edita datos (fecha de ingreso, semestre, programa, etc.).                                                                                                                                                                    | Todo cambio queda en bitácora; el semestre solo se modifica por promoción o por corrección autorizada.        |
| 5   | Operador / Administrador | Cambia el estado (congelar, suspender, retirar) indicando motivo y fecha.                                                                                                                                                    | Se ajustan las fichas pendientes y el riesgo.                                                                 |
| 6   | Sistema                  | Marca el nivel de riesgo inicial en «Sin información».                                                                                                                                                                       | Pasa a calcularse con el primer seguimiento.                                                                  |

### F4. Registro de la ficha de seguimiento (cortes, asistencia, inglés)

Reemplaza la actual «hoja de seguimiento». El formulario se construye dinámicamente a partir del modelo heredado.

| #   | Actor    | Acción                                                                                                                                           | Regla / resultado del sistema                                                                                  |
| :-- | :------- | :----------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| 1   | Operador | Selecciona el estudiante y el periodo.                                                                                                           | Si la ficha no existe, el sistema la crea; muestra el modelo y la escala de la IES en el encabezado.           |
| 2   | Operador | Registra cada corte con los campos que pide el modelo (nota, nota acumulada, $\%$ de avance, fecha de corte, o notas por asignatura y créditos). | Validaciones: rango de escala, pesos, avance creciente, fecha dentro del periodo, no se puede saltar un corte. |
| 3   | Sistema  | Calcula en vivo la nota estimada y, al completarse, la nota final, el estado académico y la nota normalizada.                                    | El operador no digita promedios calculados; solo datos fuente.                                                 |
| 4   | Operador | Registra porcentaje de asistencia, asignaturas perdidas, méritos académicos (según modelo).                                                      | Valida $0-100\%$; alerta si está bajo el mínimo.                                                               |
| 5   | Operador | Registra el cumplimiento del módulo de inglés cuando aplica (nota, aprueba/no aprueba, nivel o idioma alterno).                                  | Campo independiente; solo visible si el modelo marca inglés como extracurricular/no incluido.                  |
| 6   | Operador | Escribe observaciones por corte y recomendaciones de seguimiento; adjunta soporte (reporte de notas de la IES) si se exige.                      | Observaciones obligatorias cuando el estado es «En riesgo» o «Reprobado».                                      |
| 7   | Operador | Guarda como borrador o envía el corte.                                                                                                           | Un corte enviado se bloquea; correcciones solo con motivo y quedan versionadas.                                |
| 8   | Sistema  | Muestra el consolidado de todos los cortes del periodo en una fila.                                                                              | Alimenta reportes y semáforo.                                                                                  |
| 9   | Operador | Exporta las notas registradas.                                                                                                                   | Formato institucional, con encabezados.                                                                        |

> **Control de calidad de datos (reduce los errores de los operadores):** la ficha muestra la escala y el peso de cada corte, calcula automáticamente, impide valores fuera de rango, advierte sobre variaciones bruscas (p. ej. caída mayor a $1.0$ respecto al corte anterior), permite adjuntar el reporte oficial de notas y mantiene historial de cada edición con usuario, fecha y valor anterior.

### F5. Cierre de periodo y consolidación

| #   | Actor         | Acción                                                                                   | Regla / resultado del sistema                                   |
| :-- | :------------ | :--------------------------------------------------------------------------------------- | :-------------------------------------------------------------- |
| 1   | Operador      | Solicita el cierre de la ficha una vez cargados todos los cortes.                        | Valida que no haya cortes pendientes.                           |
| 2   | Sistema       | Calcula nota final, estado académico, indicador de inglés y nivel de riesgo del periodo. | Guarda resultados con la versión del modelo.                    |
| 3   | Administrador | Revisa casos en riesgo o con inconsistencias y puede devolver la ficha con comentarios.  | La ficha vuelve a «Pendiente de corrección».                    |
| 4   | Administrador | Aprueba el cierre.                                                                       | Ficha bloqueada; el periodo queda listo para evaluar promoción. |

### F6. Promoción al siguiente semestre

Actualmente no existe forma de promover y el semestre no se actualiza. La promoción pasa a ser un proceso explícito, configurable y auditable.

| #   | Actor         | Acción                                                                                                            | Regla / resultado del sistema                                    |
| :-- | :------------ | :---------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------- |
| 1   | Sistema       | Al cerrarse el periodo evalúa las reglas de promoción del modelo para cada estudiante.                            | Clasifica: «Cumple», «No cumple», «Requiere decisión».           |
| 2   | Operador      | Revisa la lista propuesta y ajusta casos manuales (p. ej. homologaciones, semestres con ritmo distinto).          | Todo ajuste manual exige motivo.                                 |
| 3   | Operador      | Ejecuta la promoción masiva o individual.                                                                         | Semestre actual $+ 1$; se genera la ficha del periodo siguiente. |
| 4   | Administrador | Aprueba o rechaza promociones excepcionales (estudiantes que no cumplen).                                         | Queda registrada la excepción.                                   |
| 5   | Sistema       | Para quienes no cumplen: mantiene el semestre, abre plan de mejora y actualiza el riesgo.                         | Alerta al operador y al administrador.                           |
| 6   | Sistema       | Para el último semestre cumplido: cambia el estado a «Egresado» y habilita la fase final del plan de condonación. | Cálculo de promedio general de la carrera.                       |

#### Reglas de promoción configurables

| Regla                                                | Ejemplo de parámetro                         |
| :--------------------------------------------------- | :------------------------------------------- |
| **Nota final mínima del periodo**                    | $\ge 3.5$                                    |
| **Asignaturas perdidas máximas**                     | $\le 1$                                      |
| **Asistencia mínima**                                | $\ge 80\%$                                   |
| **Cumplimiento de inglés (si aplica)**               | Aprobado o en plazo vigente                  |
| **Autorreporte del periodo diligenciado**            | Sí/No (informativo o bloqueante)             |
| **Plan de condonación sin observaciones pendientes** | Informativo                                  |
| **Promoción automática vs manual**                   | Sugerida, requiere confirmación del operador |

#### Escenarios especiales de promoción

- **Repite semestre:** el semestre no avanza, se crea un nuevo periodo con la misma etapa y se marca «repitente».
- **Congelamiento / aplazamiento:** el estudiante no se promueve; se retoma al reactivar.
- **Cambio de programa o IES:** se mantiene el histórico y se vincula al nuevo modelo desde el periodo siguiente.
- **Homologaciones o saltos de semestre:** promoción manual con soporte.
- **Programas con duración distinta:** el último semestre se define en el programa (p. ej. $10$ en Medicina, $8$ en Ingeniería).
- **Corrección de semestre mal registrado:** permitida al Administrador con motivo y bitácora.

### F7. Seguimiento de bienestar, proyecto de vida y entrevistas

| #   | Actor         | Acción                                                                                                                                                                                                                                                                    | Regla / resultado del sistema                                                                 |
| :-- | :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------- |
| 1   | Operador      | Registra los indicadores de bienestar (salud física y autocuidado, bienestar emocional y social) y de proyecto de vida (definición de metas y motivación, plan de acción para el futuro) con la periodicidad configurada (p. ej. bimestral con aplicación de entrevista). | Cada indicador usa una escala configurable (Bajo/Medio/Alto o $1-5$) y su observación.        |
| 2   | Operador      | Registra entrevistas por rol (Personal, Docente, Dir., Acudiente): periodo, texto descriptivo, objetivo y evidencias.                                                                                                                                                     | Reactiva el módulo de entrevistas. Cada rol queda con indicador de cumplimiento (verde/rojo). |
| 3   | Sistema       | Integra los indicadores al cálculo de riesgo por dimensión.                                                                                                                                                                                                               | Se muestra el puntaje por dimensión en la ficha.                                              |
| 4   | Administrador | Consulta el estado de entrevistas por IES y descarga el reporte.                                                                                                                                                                                                          | Exportación completa con filtros.                                                             |

### F8. Autorreportes del estudiante

| #   | Actor                    | Acción                                                                                                                            | Regla / resultado del sistema                                                                                     |
| :-- | :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| 1   | Sistema                  | Habilita el formulario del estudiante solo en marzo, junio, septiembre y diciembre (ventanas configurables por el Administrador). | Fuera de ventana muestra: «El autorreporte está disponible en los meses de marzo, junio, septiembre y diciembre». |
| 2   | Estudiante               | Responde las preguntas (escala Siempre, Frecuentemente, A veces, Nunca; 5 niveles con emoji) y envía.                             | Máximo un autorreporte por periodo/ventana; si ya envió, se muestra el resultado y se bloquea.                    |
| 3   | Sistema                  | Calcula la tendencia general del estudiante (Muy positiva, Positiva, Neutra, En alerta) a partir de las respuestas.               | Se guarda con fecha y se compara con la ventana anterior.                                                         |
| 4   | Sistema                  | Si la tendencia es de alerta, crea una alarma para el operador y el administrador.                                                | Aporta al riesgo de bienestar.                                                                                    |
| 5   | Administrador / Operador | Consulta los autorreportes con filtros (fecha, documento, universidad, programa) y exporta.                                       | El export incluye una columna con la tendencia general del estudiante.                                            |
| 6   | Sistema                  | Recuerda a los estudiantes que no han diligenciado al abrir y antes de cerrar la ventana.                                         | Notificaciones por correo/app.                                                                                    |

### F9. Plan de condonación

Dos fases: **Fase 1 - Propuesta** y **Fase 2 - Informe de actividades**, con corrección ante rechazo y soporte documental.

| #   | Actor                 | Acción                                                                                                                            | Regla / resultado del sistema                                                                                                                                                    |
| :-- | :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Operador / Estudiante | Crea un nuevo plan: modalidad, año, periodo, estudiante, objetivos, actividades, duración, fechas de inicio y fin, observaciones. | Las actividades se seleccionan de un catálogo configurable (semilleros, fundaciones, voluntariado, monitorías, servicio social, etc.) con opción «Otra» para casos no previstos. |
| 2   | Sistema               | Valida fechas, duración (horas/días/semanas) y que no se solape con un plan activo.                                               | Calcula intensidad total (horas/días) para el control de cumplimiento.                                                                                                           |
| 3   | Operador              | Envía el plan a revisión.                                                                                                         | Estado «En revisión».                                                                                                                                                            |
| 4   | Administrador         | Revisa y decide: Aprobar, Rechazar (con observaciones obligatorias) o Solicitar ajustes.                                          | Si aprueba: estado «Aprobado» y fecha de aprobación. Si rechaza: ver paso 5.                                                                                                     |
| 5   | Sistema               | Plan Rechazado: se habilita nuevamente la edición para el operador con las observaciones visibles.                                | El operador corrige y reenvía; se conserva historial de versiones del plan.                                                                                                      |
| 6   | Operador / Estudiante | Durante la ejecución registra actividades realizadas (fecha, horas, descripción) y carga evidencias.                              | Cada evidencia queda asociada al estudiante, plan y semestre.                                                                                                                    |
| 7   | Operador              | Genera el informe de actividades (Fase 2) desde lo registrado; puede complementar.                                                | El sistema consolida horas cumplidas vs. comprometidas.                                                                                                                          |
| 8   | Administrador         | Revisa el informe y las evidencias; marca Cumplido, Parcial o Incumplido.                                                         | Se refleja en el semáforo del plan ($\text{verde} = \text{cumplido}$, $\text{rojo} = \text{rechazado/pendiente}$).                                                               |
| 9   | Sistema               | Al cumplir todos los requisitos del programa cambia el estado del estudiante a «Condonado» y genera el acta de cierre.            | Alimenta el reporte consolidado.                                                                                                                                                 |

#### Estados del plan de condonación

| Estado                              | Descripción                            | Quién lo cambia       | Edición                                   |
| :---------------------------------- | :------------------------------------- | :-------------------- | :---------------------------------------- |
| **Borrador**                        | Plan en construcción.                  | Operador / Estudiante | Permitida                                 |
| **En revisión**                     | Enviado al administrador.              | Operador              | Bloqueada                                 |
| **Rechazado**                       | Con observaciones del administrador.   | Administrador         | Habilitada para el operador               |
| **Aprobado**                        | Propuesta aceptada.                    | Administrador         | Solo registro de actividades y evidencias |
| **En ejecución**                    | El becario desarrolla las actividades. | Sistema               | Solo actividades y evidencias             |
| **Informe presentado**              | Fase 2 enviada.                        | Operador              | Bloqueada                                 |
| **Cumplido / Parcial / Incumplido** | Resultado de la revisión.              | Administrador         | Cerrado (reapertura con motivo)           |

### F10. Cargue de evidencias

| #   | Actor                 | Acción                                                                                | Regla / resultado del sistema                                  |
| :-- | :-------------------- | :------------------------------------------------------------------------------------ | :------------------------------------------------------------- |
| 1   | Operador / Estudiante | Desde el módulo del estudiante o del plan selecciona «Cargar evidencia».              | Formularios con plan y semestre preseleccionados.              |
| 2   | Operador / Estudiante | Adjunta archivo (PDF, Word, Excel, JPG, PNG), tipo de evidencia, descripción y fecha. | Validación de formato y tamaño máximo (p. ej. $10\text{ MB}$). |
| 3   | Sistema               | Asocia el archivo al estudiante, al plan y al semestre; guarda usuario, fecha y hash. | Almacenamiento seguro; versionado, no se sobrescribe.          |
| 4   | Administrador         | Visualiza, descarga, aprueba o rechaza cada evidencia con comentario.                 | Estado por evidencia: Pendiente, Aceptada, Rechazada.          |
| 5   | Sistema               | Incluye el conteo de evidencias en el consolidado y en el semáforo del plan.          | Evidencia obligatoria configurable por modalidad.              |

> **Uso transversal:** el mismo componente de evidencias se reutiliza para soportes académicos (reporte oficial de notas), entrevistas y planes de mejora.

### F11. Riesgo, alertas y seguimiento

| #   | Actor         | Acción                                                                                                                                                    | Regla / resultado del sistema                   |
| :-- | :------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------- |
| 1   | Sistema       | Recalcula el riesgo del estudiante al cargar un corte, cerrar un periodo, recibir un autorreporte, registrar una entrevista o cambiar el estado del plan. | Proceso en segundo plano; historial por fecha.  |
| 2   | Sistema       | Asigna semáforo por dimensión y general (ver sección 8).                                                                                                  | Muestra tendencia: mejora, estable o deterioro. |
| 3   | Sistema       | Genera alertas cuando el estudiante sube de nivel de riesgo, no registra un corte a tiempo o no diligencia autorreporte.                                  | Notifica a operador y administrador.            |
| 4   | Operador      | Define y registra el plan de seguimiento (acciones, responsable, fecha).                                                                                  | Tareas con vencimiento.                         |
| 5   | Administrador | Prioriza casos en riesgo alto y hace seguimiento a las acciones.                                                                                          | Tablero de casos críticos.                      |
| 6   | Sistema       | Cierra la alerta cuando el riesgo baja o se documenta la acción.                                                                                          | Historial.                                      |

### F12. Reportes y exportaciones

| #   | Actor                    | Acción                                                                                                                     | Regla / resultado del sistema                                                                         |
| :-- | :----------------------- | :------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| 1   | Administrador / Operador | Selecciona reporte y filtros (periodo, año de convocatoria, sexo, universidad, programa, estudiante).                      | Un operador solo ve su IES.                                                                           |
| 2   | Sistema                  | Genera el reporte con todos los registros que cumplan los filtros.                                                         | Se elimina el límite de 20 registros; si es muy grande se procesa en segundo plano y se envía enlace. |
| 3   | Sistema                  | Entrega en formato institucional: logo, título, filtros aplicados, encabezados, fecha de generación y formatos de columna. | Resuelve la queja de exportes sin encabezados ni formatos.                                            |
| 4   | Usuario                  | Descarga en Excel (y PDF en reportes ejecutivos).                                                                          | Registro de quién exportó y cuándo.                                                                   |

---

## 7. Vista integral del estudiante

Se propone una hoja de vida del becario con pestañas que centralizan lo que hoy está disperso en módulos distintos, siguiendo la sugerencia del documento de modificaciones (cargar evidencias y registrar actividades desde el módulo del estudiante).

| Pestaña                          | Contenido                                                                                                                                                |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Resumen**                      | Datos básicos, IES, programa, semestre, estado, semáforo general y por dimensión, tendencia, alertas activas.                                            |
| **Académico**                    | Cortes del periodo en una fila, promedio final, nota normalizada, asistencia, asignaturas perdidas, inglés, histórico por periodo, gráfica de evolución. |
| **Bienestar y proyecto de vida** | Indicadores, entrevistas por rol, autorreportes y tendencia.                                                                                             |
| **Plan de condonación**          | Plan vigente, actividades registradas, horas cumplidas, evidencias, estados y observaciones.                                                             |
| **Evidencias**                   | Todos los archivos asociados por semestre.                                                                                                               |
| **Seguimiento y acciones**       | Plan de acción, tareas, responsables y bitácora.                                                                                                         |
| **Historial**                    | Cambios de estado, promociones, ediciones y auditoría.                                                                                                   |

---

## 8. Motor de riesgo y semáforo

### 8.1 Dimensiones e indicadores

| Dimensión               | Indicadores                                                                                                                    | Fuente                                 |
| :---------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- |
| **Aspectos académicos** | Promedio de notas (normalizado); aprobación de asignaturas; asistencia a clases; asignaturas perdidas; cumplimiento de inglés. | Ficha de seguimiento                   |
| **Bienestar**           | Salud física y autocuidado; bienestar emocional y social; tendencia del autorreporte.                                          | Seguimiento, entrevistas, autorreporte |
| **Proyecto de vida**    | Definición de metas y motivación; plan de acción para el futuro.                                                               | Seguimiento, entrevistas, autorreporte |
| **Condonación**         | Estado del plan, horas cumplidas, evidencias aprobadas.                                                                        | Plan de condonación                    |
| **General**             | Combinación ponderada de las dimensiones disponibles.                                                                          | Motor de riesgo                        |

### 8.2 Niveles del semáforo

| Nivel                           | Color              | Significado                                 | Acción esperada                             |
| :------------------------------ | :----------------- | :------------------------------------------ | :------------------------------------------ |
| **Mínimo**                      | Verde              | Cumple ampliamente.                         | Seguimiento regular.                        |
| **Bajo**                        | Verde azulado      | Cumple con alguna observación menor.        | Monitoreo.                                  |
| **Moderado**                    | Amarillo / naranja | Señales de alerta en una dimensión.         | Acción preventiva del operador.             |
| **Alto**                        | Rojo               | Incumplimiento o deterioro significativo.   | Plan de mejora y revisión de la Secretaría. |
| **Sin información / No aplica** | Gris               | Dato no registrado o dimensión no evaluada. | Completar información.                      |

### 8.3 Reglas configurables

- Los umbrales (por ejemplo $\text{promedio normalizado} < 64 = \text{Alto}$; $64-75 = \text{Moderado}$) se definen por IES y por indicador; si no se definen aplica el valor global.
- El riesgo general toma el peor nivel de las dimensiones críticas o un puntaje ponderado (a elegir por el Administrador).
- Los pesos de las dimensiones son parámetros, no están fijos en el código.
- Cada cálculo guarda la fecha y las reglas aplicadas para poder explicar por qué un estudiante está en un nivel.
- Se muestra la tendencia ($\uparrow$ mejora, estable, $\downarrow$ deterioro) comparando con el corte o periodo anterior.

---

## 9. Estadísticas, dashboards y reportes

### 9.1 Dashboard general (Administrador)

| Indicador / gráfica        | Detalle                                                                         | Cortes disponibles                         |
| :------------------------- | :------------------------------------------------------------------------------ | :----------------------------------------- |
| **Riesgo general**         | Distribución por nivel (mínimo, bajo, moderado, alto) y evolución en el tiempo. | Periodo, IES, programa, sexo, convocatoria |
| **Riesgo por IES**         | Barras apiladas por universidad.                                                | IES, programa                              |
| **Riesgo por dimensión**   | Académico, bienestar, proyecto de vida, condonación.                            | IES, periodo                               |
| **Rendimiento académico**  | Promedio normalizado, $\%$ aprobados, $\%$ reprobados, asignaturas perdidas.    | IES, programa, semestre                    |
| **Avance de seguimiento**  | $\%$ de fichas completas, cortes pendientes, cumplimiento de plazos por IES.    | IES, periodo                               |
| **Asistencia**             | Promedio y distribución.                                                        | IES, programa                              |
| **Inglés**                 | $\%$ de cumplimiento y aprobación.                                              | IES, programa                              |
| **Autorreportes**          | $\%$ de participación y tendencia general (por ventana).                        | IES, programa, periodo                     |
| **Entrevistas**            | $\%$ de cobertura por rol.                                                      | IES                                        |
| **Plan de condonación**    | Estados, horas cumplidas, evidencias cargadas, tiempos de aprobación.           | IES, programa, año                         |
| **Promociones**            | Promovidos, repitentes, congelados, retirados, egresados.                       | Periodo, IES                               |
| **Perfil de la población** | Distribución por edad y sexo, estudiantes activos por IES y programa.           | Convocatoria                               |
| **Alertas**                | Casos críticos y su antigüedad.                                                 | IES                                        |

### 9.2 Dashboard de la IES (Operador)

- Lista de sus estudiantes con semáforo, tendencia y pendientes (cortes por cargar, entrevistas, planes con observaciones).
- Comparativo de su IES frente al promedio del programa (anonimizado).
- Calendario de fechas límite y tareas abiertas.

### 9.3 Reportes del sistema

| Reporte                                          | Contenido clave                                                                                                                                                       | Notas                                                 |
| :----------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| **Nivel de riesgo**                              | Estudiante, periodo, documento, promedio, $\%$ de cortes evaluados, promedio estimado, asignaturas perdidas, méritos, asistencia, indicadores por dimensión y riesgo. | Cortes del estudiante en una fila (Corte 1, 2, 3, 4). |
| **Entrevistas**                                  | Cobertura por rol y texto de entrevistas.                                                                                                                             | Reactivado.                                           |
| **Autorreportes**                                | Fecha, estudiante, tendencia, universidad, programa y respuestas.                                                                                                     | Incluye columna de tendencia general en el export.    |
| **Plan de condonación**                          | Estudiante, modalidad, periodo, estado, fechas, intensidad, evidencias.                                                                                               | Exporta todos los registros filtrados.                |
| **Notas por IES**                                | Notas registradas con modelo, cortes y normalización.                                                                                                                 | Exportable por filtros.                               |
| **Consolidado de cumplimiento del beneficiario** | Ver 9.4.                                                                                                                                                              | Excel institucional.                                  |
| **Promociones y estados**                        | Movimientos de semestre y cambios de estado.                                                                                                                          | Auditoría.                                            |
| **Bitácora**                                     | Cambios y exportaciones.                                                                                                                                              | Solo Administrador.                                   |

### 9.4 Reporte consolidado de cumplimiento del beneficiario

| Sección                   | Campos                                                                               |
| :------------------------ | :----------------------------------------------------------------------------------- |
| **Información general**   | Nombre, documento, universidad, programa, semestre.                                  |
| **Seguimiento académico** | Promedio registrado (escala IES y normalizada), estado académico, fecha de registro. |
| **Permanencia**           | Porcentaje de asistencia, fecha de seguimiento.                                      |
| **Autorreportes**         | Número de autorreportes realizados, fecha de cada autorreporte, estado y tendencia.  |
| **Plan de condonación**   | Modalidad, estado del plan, fecha de aprobación, evidencia cargada, observaciones.   |

### 9.5 Formato institucional de exportación

- Encabezado con logo de la Secretaría, nombre del programa, nombre del reporte, filtros aplicados y fecha/hora de generación.
- Encabezados de columna con estilo, tipos de datos correctos (fechas, porcentajes, notas con decimales), filtros de tabla y ancho ajustado.
- Pie con responsable y página.
- Para volúmenes grandes: generación asíncrona con notificación.

---

## 10. Modelo de datos conceptual

Entidades principales y relaciones (diseño lógico para pasar a la solución de software):

| Entidad                               | Campos clave                                                                                                                                                                      | Relaciones                                                                             |
| :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| **IES**                               | `id`, `nombre`, `NIT`, `estado`, `contacto`                                                                                                                                       | $1\text{ IES} \rightarrow N\text{ programas}$, $N\text{ usuarios}$, $N\text{ modelos}$ |
| **Programa**                          | `id`, `ies_id`, `nombre`, `duración (semestres)`, `jornada`                                                                                                                       | $N\text{ estudiantes}$; puede tener ajuste de modelo                                   |
| **ModeloCalificacion**                | `id`, `ies_id`, `programa_id (opcional)`, `nombre`, `plantilla`, `escala_min`, `escala_max`, `nota_minima`, `periodicidad`, `regla_calculo`, `versión`, `vigente_desde`, `estado` | $1\text{ modelo} \rightarrow N\text{ cortes}$, $N\text{ reglas}$                       |
| **CorteConfig**                       | `id`, `modelo_id`, `orden`, `nombre`, `peso_pct`, `tipo_nota (ponderada/acumulada/avance/directa)`, `obligatorio`                                                                 | Pertenece a `ModeloCalificacion`                                                       |
| **ReglaPromocion / ReglaRiesgo**      | `id`, `modelo_id`, `indicador`, `operador`, `valor`, `nivel`, `peso`                                                                                                              | Parametrizable por IES                                                                 |
| **Periodo**                           | `id`, `código`, `inicio`, `fin`, `ventana_cortes`, `estado`                                                                                                                       | $N\text{ fichas}$                                                                      |
| **Estudiante**                        | `id`, `datos personales`, `documento`, `ies_id`, `programa_id`, `convocatoria`, `semestre_actual`, `estado`, `fecha_ingreso`                                                      | $N\text{ fichas}$, $N\text{ planes}$, $N\text{ autorreportes}$                         |
| **FichaSeguimiento**                  | `id`, `estudiante_id`, `periodo_id`, `modelo_version_id`, `nota_final`, `nota_normalizada`, `estado_academico`, `asistencia`, `observaciones`, `estado`                           | $N\text{ cortes}$, $N\text{ asignaturas}$                                              |
| **CorteRegistro**                     | `id`, `ficha_id`, `corte_id`, `nota`, `nota_acumulada`, `avance_pct`, `fecha`, `observación`                                                                                      | Pertenece a `FichaSeguimiento`                                                         |
| **AsignaturaRegistro**                | `id`, `ficha_id`, `nombre`, `créditos`, `nota`, `aprobada`                                                                                                                        | Pertenece a `FichaSeguimiento`                                                         |
| **InglesModulo**                      | `id`, `ficha_id`, `aplica`, `nota`, `aprueba`, `nivel/idioma`                                                                                                                     | Pertenece a `FichaSeguimiento`                                                         |
| **IndicadorBienestar**                | `id`, `ficha_id`, `indicador`, `valor`, `observación`                                                                                                                             | Pertenece a `FichaSeguimiento`                                                         |
| **Entrevista**                        | `id`, `estudiante_id`, `periodo_id`, `rol`, `texto`, `fecha`                                                                                                                      | Pertenece a `Estudiante`                                                               |
| **Autorreporte**                      | `id`, `estudiante_id`, `ventana (mar/jun/sep/dic)`, `fecha`, `respuestas`, `tendencia`                                                                                            | Único por estudiante y ventana                                                         |
| **PlanCondonacion**                   | `id`, `estudiante_id`, `modalidad`, `año`, `periodo`, `objetivos`, `descripción`, `duración`, `fechas`, `estado`, `observaciones_admin`, `versión`                                | $N\text{ actividades}$, $N\text{ evidencias}$                                          |
| **ActividadCatalogo / ActividadPlan** | Catálogo configurable; actividades ejecutadas con fecha y horas                                                                                                                   | Pertenece a `PlanCondonacion`                                                          |
| **Evidencia**                         | `id`, `estudiante_id`, `plan_id`, `periodo_id`, `tipo`, `archivo`, `formato`, `estado`, `cargada_por`, `fecha`, `hash`                                                            | Transversal                                                                            |
| **RiesgoCalculo**                     | `id`, `estudiante_id`, `periodo_id`, `dimensión`, `nivel`, `puntaje`, `tendencia`, `reglas_aplicadas`, `fecha`                                                                    | Historial                                                                              |
| **Alerta / Tarea**                    | `id`, `estudiante_id`, `tipo`, `estado`, `responsable`, `vencimiento`                                                                                                             | Seguimiento                                                                            |
| **Usuario / Rol / Permiso**           | `credenciales`, `rol`, `ies_id (alcance)`                                                                                                                                         | Seguridad                                                                              |
| **Bitácora**                          | `usuario`, `acción`, `entidad`, `valor anterior/nuevo`, `fecha`                                                                                                                   | Auditoría                                                                              |

---

## 11. Roles y permisos

| Función                                          |          Admin          |   Operador IES   |   Estudiante    | Consulta |
| :----------------------------------------------- | :---------------------: | :--------------: | :-------------: | :------: |
| **Configurar IES/programas/periodos**            |            ✓            |        —         |        —        |    —     |
| **Configurar modelo de calificación**            |            ✓            | ✓ (si se delega) |        —        |    —     |
| **Gestionar estudiantes**                        |            ✓            |    ✓ (su IES)    |        —        |    —     |
| **Registrar fichas, cortes, asistencia, inglés** |        Revisión         |        ✓         |        —        |    —     |
| **Cerrar periodo**                               |       ✓ (aprueba)       |   ✓ (solicita)   |        —        |    —     |
| **Promover semestre**                            | ✓ (aprueba excepciones) |        ✓         |        —        |    —     |
| **Diligenciar autorreporte**                     |            —            |        —         |  ✓ (ventanas)   |    —     |
| **Crear/corregir plan de condonación**           |            —            |        ✓         | ✓ (actividades) |    —     |
| **Aprobar/rechazar plan**                        |            ✓            |        —         |        —        |    —     |
| **Cargar evidencias**                            |            —            |        ✓         |        ✓        |    —     |
| **Ver dashboards y reportes**                    |        ✓ (todos)        |    ✓ (su IES)    | Su información  |    ✓     |
| **Exportar**                                     |            ✓            |    ✓ (su IES)    |        —        |    ✓     |
| **Bitácora**                                     |            ✓            |        —         |        —        |    —     |

---

## 12. Reglas de negocio transversales

- Un estudiante pertenece a una sola IES y programa activo a la vez; el histórico se conserva.
- Un estudiante tiene una ficha por periodo y un autorreporte por ventana.
- La suma de pesos de los cortes de un modelo debe ser $100\%$ para poder publicarlo.
- Una versión de modelo publicada no se edita; se crea una nueva.
- Periodos cerrados no se modifican sin reapertura autorizada y motivo.
- Todo cambio sensible (notas, estados, semestre, planes) queda en bitácora.
- Los operadores solo acceden a datos de su IES; los estudiantes solo a sus datos.
- Las observaciones son obligatorias cuando el estado es _En riesgo_, _Reprobado_ o _Rechazado_.
- Datos personales y de bienestar con tratamiento de protección de datos (consentimiento, acceso restringido, anonimización en estadísticas comparativas).
- Las notificaciones se disparan por eventos (cortes por vencer, riesgos, rechazos, autorreportes).
- Ningún dato calculado (promedio, estado, riesgo) se digita manualmente.

---

## 13. Escenarios y casos especiales

| Escenario                                                         | Tratamiento propuesto                                                                                   |
| :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| **IES que califica por cortes distintos entre programas**         | Ajuste de modelo por programa con herencia del modelo base de la IES.                                   |
| **IES con cortes que cambian por semestre**                       | Nueva versión de modelo con vigencia desde el periodo.                                                  |
| **Corte sin nota por inasistencia o excusa**                      | Estado de corte «Sin calificar/Excusa» con soporte; se excluye del cálculo o se asigna $0$ según regla. |
| **Nota recibida en otra escala**                                  | Modelo con tabla de equivalencias y conversión a normalizada.                                           |
| **Estudiante con asignaturas de periodos distintos (nivelación)** | Registro por asignatura con periodo propio (modelo M5).                                                 |
| **Asignatura cancelada o validada**                               | Estado de asignatura: «Cancelada» o «Validada», excluida del cálculo.                                   |
| **Inglés no incluido en el currículo**                            | Campo independiente con nota y aprobación; reglas de riesgo propias.                                    |
| **Operador comete error de captura**                              | Corrección con motivo, historial y re-cálculo; alerta de variación atípica.                             |
| **Cambio de operador de la IES**                                  | Reasignación de usuarios; el historial conserva el autor.                                               |
| **Plan rechazado repetidamente**                                  | Contador de rechazos; tras el límite se escala a revisión presencial.                                   |
| **Estudiante sin autorreporte en la ventana**                     | Alerta y marca «No diligenció» en el consolidado.                                                       |
| **Carga masiva con errores**                                      | Se aceptan las filas válidas y se entrega reporte de rechazadas.                                        |
| **Reapertura de un periodo cerrado**                              | Solo Administrador; motivo y nuevo cierre.                                                              |

---

## 14. MVP y roadmap

### 14.1 Objetivo del MVP

Entregar al **31 de diciembre 2026** un núcleo que elimine el error de captura de notas, permita configurar el modelo por IES, habilite la promoción de semestre, corrija los problemas bloqueantes (plan de condonación, autorreportes, exportes) y ofrezca visibilidad básica de riesgo.

### 14.2 Alcance del MVP

| Bloque                   | Funcionalidades incluidas                                                                                                                                                                                                   |
| :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Configuración**        | Alta de IES y programas; periodos; configurador de modelo con plantillas M1 (ponderado), M2 (acumulado), M3 (avance), M4 (final único); escala y mínima; cortes ($3-4$) y pesos; versionado simple; herencia a estudiantes. |
| **Estudiantes**          | Alta individual y carga masiva; edición; estados básicos; promoción de semestre masiva/individual con reglas simples.                                                                                                       |
| **Ficha de seguimiento** | Formulario dinámico por modelo; cálculo automático de nota final y estimada; asistencia; inglés; observaciones; consolidado de cortes en una fila; exportación.                                                             |
| **Autorreportes**        | Ventanas marzo/junio/septiembre/diciembre; un envío por ventana; mensaje informativo; tendencia en el export.                                                                                                               |
| **Plan de condonación**  | Re-edición tras rechazo; catálogo básico de actividades con opción «Otra»; carga de evidencias (PDF, Word, Excel, JPG, PNG) asociadas a estudiante y semestre.                                                              |
| **Riesgo**               | Semáforo académico con umbrales configurables; semáforo general; tendencia básica.                                                                                                                                          |
| **Reportes**             | Export completo sin límite de 20 registros; formato institucional; reporte de nivel de riesgo con cortes en una fila; reporte consolidado de cumplimiento (primera versión).                                                |
| **Seguridad**            | Roles Admin, Operador, Estudiante; bitácora de cambios críticos.                                                                                                                                                            |

### 14.3 Fuera del MVP (siguientes fases)

| Fase       | Contenido                                                                                                                                                                                                                                                                               |
| :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fase 2** | Modelos M5 (créditos/asignaturas), M6 y M7; ajuste por programa; simulador de modelo; reglas de riesgo completas por dimensión; entrevistas reactivadas con carga de evidencias; informe de actividades generado automáticamente; alertas y tareas; dashboard por IES con comparativos. |
| **Fase 3** | Notificaciones avanzadas; analítica predictiva de deserción; app móvil del estudiante; integración con sistemas académicos de las IES (carga automática de notas); firmas y actas digitales; tablero de georreferenciación; API pública.                                                |

### 14.4 Criterios de aceptación del MVP

- Una IES nueva puede configurar su modelo y empezar a cargar notas sin apoyo de desarrollo.
- Dos IES con modelos distintos registran estudiantes y el sistema calcula correctamente la nota final de cada una.
- El operador no digita promedios calculados y no puede ingresar notas fuera de rango.
- Un estudiante puede ser promovido al siguiente semestre y su ficha del nuevo periodo se genera con el modelo heredado.
- Un plan rechazado vuelve a ser editable por el operador.
- Se pueden adjuntar evidencias de los cuatro formatos y quedan asociadas al estudiante y semestre.
- El estudiante solo puede diligenciar autorreportes en los cuatro meses habilitados y una vez por ventana.
- El export de planes devuelve el $100\%$ de los registros filtrados con encabezados y formato institucional.
- El semáforo de riesgo se muestra por estudiante y por IES en el dashboard.

### 14.5 Secuencia de construcción sugerida

| Sprint | Entregables                                                                  |
| :----- | :--------------------------------------------------------------------------- |
| **1**  | Modelo de datos, IES/programas/periodos, roles y bitácora.                   |
| **2**  | Configurador de modelos (M1-M4), versionado y herencia.                      |
| **3**  | Estudiantes (alta, masiva, estados) y generación de fichas.                  |
| **4**  | Ficha dinámica, cálculo, validaciones, consolidado de cortes y exportación.  |
| **5**  | Cierre de periodo y promoción de semestre.                                   |
| **6**  | Autorreportes con ventanas; plan de condonación con re-edición y evidencias. |
| **7**  | Riesgo y semáforo; dashboard; reportes y formato institucional.              |
| **8**  | Pruebas con 2-3 IES piloto, ajustes y capacitación a operadores.             |

---

## 15. Trazabilidad con el documento de modificaciones

| Punto del documento                    | Requerimiento                                                                                                                                       | Cómo se resuelve                                          | Sección  |
| :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- | :------- |
| **Principal / Dashboard**              | Información general en dashboard.                                                                                                                   | Dashboard con riesgo, rendimiento, avance, perfil.        | 9        |
| **Menú Entrevista**                    | Módulo sin uso; entrevistas por rol.                                                                                                                | Reactivado con registro por rol, evidencias y cobertura.  | F7, 9.3  |
| **Módulo Estudiante - Editar**         | Editar fecha de ingreso y semestre; el semestre no se actualiza ni se promueve.                                                                     | Edición con bitácora y flujo de promoción de semestre.    | F3, F6   |
| **Hoja de seguimiento**                | Modelo de notas por cortes; porcentaje por corte; acumulado/ponderado/avance; cálculo automático; exportar; asistencia; observaciones; consolidado. | Motor de modelos configurable, herencia y ficha dinámica. | 4, F4    |
| **Cumplimiento de inglés**             | Campo independiente: nota y aprueba/no; nivel de inglés o idioma alterno.                                                                           | Parámetro del modelo y campo propio en la ficha.          | 4.2, F4  |
| **Plan de condonación - estandarizar** | Cargar objetivos y elegir actividades de lista definida, con «otras».                                                                               | Catálogo configurable de actividades.                     | F9       |
| **Req. - Reedición tras rechazo**      | Habilitar edición y ajustes.                                                                                                                        | Estado «Rechazado» reabre edición con historial.          | F9       |
| **Req. 5 - Evidencias**                | Cargar PDF, Word, Excel, JPG/PNG; asociadas a estudiante y semestre; cargar desde módulo del estudiante.                                            | Componente de evidencias y vista integral del estudiante. | F10, 7   |
| **Reportes - Nivel de riesgo**         | Tendencia por semáforo; cortes en una fila.                                                                                                         | Reporte con cortes en una fila y tendencia.               | 8, 9.3   |
| **Autorreporte / Req. 3**              | Solo marzo, junio, septiembre, diciembre; mensaje; columna de tendencia en export.                                                                  | Ventanas configurables, una vez por ventana.              | F8       |
| **Req. 6 Consolidado**                 | Reporte en Excel con información general, académico, permanencia, autorreportes, plan.                                                              | Reporte consolidado de cumplimiento.                      | 9.4      |
| **Requerimiento general - Export**     | Exports sin encabezados ni formato.                                                                                                                 | Formato institucional.                                    | 9.5, F12 |
| **Req. 1 - Export planes**             | Límite de 20 registros.                                                                                                                             | Exportación completa con filtros y proceso asíncrono.     | F12      |

---

## 16. Puntos por definir para refinar los flujos

1. Levantar con cada IES su modelo real de calificación (cortes, pesos, escala, mínima, tratamiento del acumulado y del avance).
2. Confirmar si el número de cortes será fijo de 3 a 4 o variable por IES.
3. Definir los umbrales oficiales del semáforo y la ponderación de dimensiones del riesgo.
4. Definir los criterios de promoción y las condiciones de pérdida o suspensión del beneficio.
5. Definir cómo se reporta el nivel de inglés o idioma alterno y qué escala usa.
6. Definir el catálogo inicial de actividades de condonación y las evidencias obligatorias por modalidad.
7. Confirmar si los estudiantes pueden cargar evidencias directamente o solo el operador.
8. Definir tamaño máximo y tiempo de conservación de archivos; política de protección de datos.
9. Definir periodicidad del seguimiento de bienestar y proyecto de vida.
10. Definir si habrá integración futura con los sistemas académicos de las IES.
