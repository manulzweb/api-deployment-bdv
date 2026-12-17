# Changelog

## Cómo anotar un cambio

Cada rama anota sus cambios en su propio archivo, `docs/changelog/unreleased/<rama>.md`, con la `/` del nombre de la rama cambiada por `-` (`fix/dev-cors-any-port` → `fix-dev-cors-any-port.md`):

```md
# fix/dev-cors-any-port

- Qué cambia y por qué, en una línea por cambio.
```

Como cada rama tiene su archivo, dos PR nunca chocan en el changelog. Si la rama recibe más cambios, se edita el mismo archivo.

## Al pasar `develop` a `main`

1. Juntar los archivos de `unreleased/` en `releases/<dd-mm-aaaa>.md`, un apartado por rama, con el número de su PR.
2. Borrar los archivos de `unreleased/` que se juntaron.
3. Hacerlo en una rama `release/<versión>` o en el PR de `develop` a `main`.

## Historial

`history/` guarda los changelogs diarios hasta el 15-12-2026, del formato anterior.
