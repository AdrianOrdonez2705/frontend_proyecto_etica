# SixSeven Academy — frontend

## Operación

- Leer [las convenciones frontend](.agents/rules/frontend-conventions.md) antes de cambiar la interfaz. Reutilizar el diseño sincronizado y los componentes que cubran el caso.
- Base de esta auditoría: `d740a886390e9694b97b658b0ba949abcf6de072`, rama `Octa`. Etapa 2 aprobada el 2026-11-29: implementación y pruebas locales del módulo de logs.
- `npm ci`, `npm run dev`, `npm run build`. Para el entorno aislado completo usar los scripts `tools/local` de la raíz común; ver `../docs/local-development.md`.
- No versionar `.env`, credenciales, datos reales o salidas privadas. Publicar `Octa` requiere comprobar antes los disparadores de despliegue; si no se pueden verificar, dejar commits locales y pedir una decisión concreta, conforme al encargo original.
- Bitácora y diseño: `../docs/progress.md` y `../docs/logs-design.md`, fuera de ambos repositorios.

<!-- codebase-memory-mcp:start -->
# Codebase Knowledge Graph (codebase-memory-mcp)

This project uses codebase-memory-mcp to maintain a knowledge graph of the codebase.
ALWAYS prefer MCP graph tools over grep/glob/file-search for code discovery.

## Priority Order
1. `search_graph` — find functions, classes, routes, variables by pattern
2. `trace_path` — trace who calls a function or what it calls
3. `get_code_snippet` — read specific function/class source code
4. `query_graph` — run Cypher queries for complex patterns
5. `get_architecture` — high-level project summary

## When to fall back to grep/glob
- Searching for string literals, error messages, config values
- Searching non-code files (Dockerfiles, shell scripts, configs)
- When MCP tools return insufficient results
<!-- codebase-memory-mcp:end -->
