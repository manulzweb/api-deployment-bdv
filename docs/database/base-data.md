# Datos base

Cada despliegue carga estas universidades y sus programas si todavía no existen (`app/scripts/load-base-data.ts`). No modifica las que ya están registradas.

- Quedan en borrador hasta publicar y asignar su modelo de calificación.
- La jornada no figura en las fuentes: todos los programas se cargan como diurnos. Corrígela en la aplicación si no lo es.
- No se cargan periodos, usuarios, estudiantes ni planes de condonación.
- Fuente de la lista de universidades: [convocatoria 2027](https://www.sedbaq.com.co/educacionsuperior/index.php/enterate/convocatorias/abierta-la-convocatoria-2027-de-la-beca-de-tu-vida-para-jovenes-de-barranquilla).

## Modelos de calificación y autorreporte

- Se cargan en borrador los modelos M1 a M4 y el de promedio (sección 4.3 del diseño funcional): escala 0 a 5, nota mínima 3,0 y un decimal. Un administrador los revisa, publica y asigna.
- El formulario de autorreporte se carga publicado, con las 26 preguntas del banco, solo si no hay ninguno.
- **Los puntajes y los umbrales de tendencia del formulario están pendientes de aprobación** (`app/prisma/seeds/form.sql`). Para cambiarlos, publica una versión nueva desde Configuración.

## Fuentes por universidad

### Universidad del Norte

[NIT](https://guayacan02.uninorte.edu.co/4PL1CACI0N35/normatividad_interna/upload/File/rte/5_Certificacion_Revisor_Fiscal_Permanencia_RTE.pdf#page=1)

- [Derecho](https://www.uninorte.edu.co/web/derecho) · 10 semestres
- [Psicología](https://www.uninorte.edu.co/web/psicologia) · 10 semestres
- [Ingeniería Industrial](https://www.uninorte.edu.co/web/ingenieria-industrial) · 10 semestres
- [Contaduría Pública](https://www.uninorte.edu.co/web/contaduria-publica) · 8 semestres
- [Ingeniería de Sistemas](https://www.uninorte.edu.co/documents/15954508/53228406/C-30887_EI_MERPRE_VOW_Ing-Sistemas.pdf/4a9e837a-3b4b-289f-4bc7-440506947835#page=1) · 10 semestres

### Universidad Simón Bolívar

[NIT](https://www.unisimon.edu.co/showimagen/showpdf/2025_memoria_ecomomica.pdf#page=8)

- [Derecho](https://www.unisimon.edu.co/en/pregrados/derecho-acreditado/barranquilla) · 9 semestres
- [Psicología](https://mercadeo.unisimon.edu.co/psicologia/) · 9 semestres
- [Ingeniería Industrial](https://unisimon.edu.co/pregrados/ingenieria-industrial-acreditado/barranquilla) · 9 semestres
- [Contaduría Pública](https://mercadeo.unisimon.edu.co/contaduria-publica/) · 9 semestres
- [Ingeniería de Sistemas](https://www.unisimon.edu.co/pregrados/ingenieria-de-sistemas-acreditado/barranquilla) · 9 semestres

### Universidad Libre

[NIT](https://www.unilibre.edu.co/wp-content/uploads/2025/12/INVITACION-N%C2%B005-2025-OUTSOURCING-CONTABLE-IN-HOUSE-A-NIVEL-NACIONAL.pdf#page=3)

- [Derecho](https://www.unilibre.edu.co/pregrados/derecho-barranquilla) · 10 semestres
- [Medicina](https://www.unilibre.edu.co/pregrados/medicina-barranquilla/) · 12 semestres
- [Ingeniería Industrial](https://www.unilibre.edu.co/pregrados/ingenieria-industrial-barranquilla) · 8 semestres
- [Contaduría Pública](https://www.unilibre.edu.co/pregrados/contaduria-publica-barranquilla/) · 8 semestres
- [Ingeniería de Sistemas](https://www.unilibre.edu.co/pregrados/ingenieria-de-sistemas-barranquilla/) · 8 semestres

### Universidad de la Costa

[NIT](https://www.cuc.edu.co/wp-content/uploads/2026/02/R_023448_28112025.pdf#page=6)

- [Derecho](https://www.cuc.edu.co/derecho) · 10 semestres
- [Psicología](https://www.cuc.edu.co/psicologia) · 10 semestres
- [Ingeniería Industrial](https://www.cuc.edu.co/ingenieria-industrial) · 8 semestres
- [Contaduría Pública](https://www.cuc.edu.co/contaduria-publica) · 8 semestres
- [Ingeniería de Sistemas](https://www.cuc.edu.co/course/ingenieria-de-sistemas) · 10 semestres
