# Documentos para agentes de IA

Todo lo que se escribe para que lo lea un agente de IA vive en esta carpeta.

| Archivo                             | Para qué                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| [AGENTS.md](instructions/AGENTS.md) | Reglas del repositorio para cualquier persona o agente: alcance, código y Git. |

## Cómo lo encuentra cada herramienta

- **Codex, opencode, freebuff y similares** buscan `AGENTS.md` en la raíz. Ese archivo es solo un puntero a `ai/instructions/AGENTS.md`.
- **Claude Code** carga `.claude/CLAUDE.md`, que es local (no se versiona) e importa `ai/instructions/AGENTS.md` con `@../ai/AGENTS.md`.

## Reglas

- No se crean documentos para IA fuera de `ai/`; la única excepción es el puntero `AGENTS.md` de la raíz.
- La configuración local de cada herramienta (`.claude/`, `.omc/`, `.freebuff/`) no se versiona.
- La fuente de las reglas es una sola: `ai/instructions/AGENTS.md`. Las demás herramientas la importan o la enlazan; no la copian.
