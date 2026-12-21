# Acceso a la aplicación

**Quién inicia:** cualquier persona con cuenta.

## Ingresar

1. En **Iniciar sesión**, escriba **Correo institucional** y **Contraseña**.
2. Marque **Mantener sesión** solo si el equipo es personal.
3. Pulse **Ingresar**.

## Recuperar la contraseña

1. Pulse **Olvidaste tu contraseña?**.
2. En **Recuperar contraseña**, escriba su correo y pulse **Enviar correo**.
3. Verá: «Si el correo está registrado, recibirás un enlace para cambiar tu contraseña.»
4. Abra el enlace antes de 15 minutos, complete **Nueva contraseña** y **Confirmar contraseña**.

## Primera contraseña

Las cuentas nuevas reciben un enlace para definirla, válido por 48 horas.

**Acceder con código** no funciona actualmente.

## Estados de la cuenta

Activa (puede ingresar), bloqueada por 15 minutos tras 3 intentos fallidos, o inactiva (no puede ingresar).

```mermaid
flowchart LR
  subgraph Persona
    A[Escribe correo y contraseña]
    R[Pide recuperar contraseña]
    N[Define nueva contraseña]
  end
  subgraph Aplicación
    B{¿Datos correctos y cuenta activa?}
    C[Muestra Inicio]
    D[Muestra un mensaje de error]
    E[3 fallos: bloqueo de 15 minutos]
    F[Envía enlace si el correo existe]
  end
  A --> B
  B -- Sí --> C
  B -- No --> D --> A
  D --> E
  R --> F --> N --> A
```
