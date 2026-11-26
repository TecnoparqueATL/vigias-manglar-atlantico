# ManglarHack Atlántico 2026 — reglas para los agentes (Gemini, Codex, Claude)

## El reto
Competencia de la C.R.A. (Corporación Autónoma Regional del Atlántico) y la Universidad Simón Bolívar:
diseñar una **herramienta digital que proteja los manglares del Atlántico en tiempo real**.
Equipos de 3. El ganador pilota su proyecto con la C.R.A. en el departamento.
Objetivo: que este proyecto gane. Útil para la C.R.A., fácil de usar, demostrable en vivo, bien presentado.

## Cómo trabajamos
- Cada agente trabaja SOLO en su rama (`gemini/...` o `codex/...`). `main` la revisa y publica Claude.
- Cambios pequeños y enfocados, con commits claros en español.
- Al terminar, anota en `NOTAS/<tu-nombre>.md`: qué hiciste, por qué ayuda a ganar y qué falta.
- Todo el texto visible para el usuario va en español (Colombia).
- Nunca escribas contraseñas, tokens ni claves en el código ni en las notas. Los secretos van en `.env` (no está en git).
- No intentes acceder a nada fuera de este repositorio ni a otros servicios del servidor.
- Si una idea es grande, propónla en tus notas antes de construirla entera.

## Stack
- Node.js 20 en el servidor. Publicado en https://manglar.agroeve.com (puerto interno 3100).
- Base de datos PostgreSQL propia: `manglar_db` (sin acceso a otras bases).
