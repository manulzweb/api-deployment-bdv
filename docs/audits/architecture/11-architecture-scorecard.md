# 11. Puntuación

Escala: 90 o más, ejemplar; 75-89, sólido; 60-74, funciona con carencias importantes; 40-59, débil; menos de 40, deficiente. Es un juicio técnico, no una certificación.

| Dimensión                   |      Peso | Nota |    Aporta | Motivo                                                        |
| --------------------------- | --------: | ---: | --------: | ------------------------------------------------------------- |
| Modularidad                 |      15 % |   78 |     11,70 | 0 ciclos y límites probados; sin dueños de tablas             |
| Acoplamiento y cohesión     |      15 % |   74 |     11,10 | Capas cohesionadas; escrituras entre módulos                  |
| Mantenibilidad              |      15 % |   79 |     11,85 | Complejidad 2,03 y duplicación 0,81 %; transacciones sin tipo |
| Arquitectura de seguridad   |      15 % |   80 |     12,00 | Denegado por defecto; segunda vía y sin segundo factor        |
| Persistencia y multitenancy |      10 % |   70 |      7,00 | Buen aislamiento; dos P1 en las vistas                        |
| Testabilidad                |      10 % |   79 |      7,90 | Base real en integración; nada une HTTP y base                |
| Escalabilidad               |       5 % |   62 |      3,10 | La apertura falla con 4000 estudiantes; límites sin medir     |
| Resiliencia                 |       5 % |   62 |      3,10 | Riesgo y reportes duraderos; eventos no                       |
| Observabilidad              |       5 % |   42 |      2,10 | Solo logs y sin avisos                                        |
| Documentación y experiencia |       5 % |   64 |      3,20 | Mucha cobertura, poca exactitud                               |
| **Total**                   | **100 %** |      | **73,05** | **73/100**                                                    |
