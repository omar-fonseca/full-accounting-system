# Índice de conocimiento

Comienza en [EXECUTION_STATE.md](EXECUTION_STATE.md). Usa el SHA del hallazgo para distinguir el comportamiento del código de las decisiones de producto.

| Consulta | Fuente vigente | Antecedente a contrastar |
| --- | --- | --- |
| Objetivos, roles y privacidad | [AGENTS.md](../../AGENTS.md) | [Descripción original](../01-project-overview.md), [roles históricos](../23-roles-and-permissions.md) |
| Recuperación, prioridades y publicación | [Plan maestro](RECOVERY_PLAN.md), [ADR de la base](ADR-001-base.md) | [Roadmap anterior](../02-development-roadmap.md), [flujo Git](../18-git-workflow.md) |
| Arquitectura y datos | [Constitución](../../AGENTS.md), [evidencia de implementación](EVIDENCE.md) | [AS-IS anterior](../06-current-architecture.md), [TO-BE anterior](../07-target-architecture.md), [base de datos](../15-database.md) |
| Acceso, frontend y calidad | [Hallazgos R0](EVIDENCE.md) | [Auditoría técnica](../10-project-audit.md), [seguridad](../19-security.md), [landing](../09-landing-home.md), [pruebas](../12-testing.md) |
| Biblioteca histórica | [Inventario original](../11-documentation-inventory.md) | [Aprendizaje](../05-learning-notes.md), [historial de errores](../04-bug-history.md) |

El plan de recuperación sustituye la secuencia de gates anterior. Las auditorías anteriores a los cambios de identidad y ventas conservan valor histórico. Para afirmar comportamiento actual, sigue la ruta HTTP hasta servicio y persistencia en el SHA revisado.

## Fuentes del fundador

[NO CONSTA EN HISTORIAL] La búsqueda por nombre en el checkout original y las referencias Git locales no localizó `01_negocio.md`, `KORE_Station_02_Seguridad_Identidad_Gobierno.md`, `KORE_Station_03_Data_Platform_Migracion_PostgreSQL.md`, `KORE_Station_04_Arquitectura_Stack_Ingenieria_Software.md`, `KORE_Station_05_Infraestructura_Despliegue_Operacion.md` ni `00-KORE-Station-consolidado.md`. El adjunto recibido define la misión. Quedan pendientes los detalles de negocio, MFA, migración, arquitectura y operación que requieran esas versiones finales. Incorporar procedencia y versión cuando las entregue el fundador.

## Procedimientos portables

- [Recuperación y releases](../../.agents/skills/kore-recovery/SKILL.md) para comparar referencias, documentar y publicar.
- [Incremento empresarial](../../.agents/skills/kore-increment/SKILL.md) para requisitos, DDD, backend, datos y frontend.
- [Revisión y validación](../../.agents/skills/kore-review/SKILL.md) para arquitectura, seguridad, integridad, testing y operación. Elige solo el perfil pertinente.

Codex y Antigravity documentan el descubrimiento local en `.agents/skills`. La interfaz Agents Window documentada por Cursor admite la misma raíz. Los perfiles previos de Codex y Cursor conservan sus nombres y dirigen al procedimiento compartido. Claude Code importa AGENTS.md desde CLAUDE.md. En otros clientes se puede seguir el índice por ruta. Consulta el alcance realmente probado en [EVIDENCE.md](EVIDENCE.md). Fuentes oficiales consultadas el 11 de diciembre de 2026. [Codex skills](https://developers.openai.com/codex/skills/), [subagentes Codex](https://developers.openai.com/codex/subagents/), [skills Cursor](https://cursor.com/docs/context/skills), [subagentes Cursor](https://cursor.com/docs/context/subagents), [skills Antigravity](https://antigravity.google/docs/skills/), [memoria Claude Code](https://code.claude.com/docs/en/memory).

Para origen API y reintentos de ventas consulta [ADR 002](ADR-002-sale-retry.md) y la unidad correctiva en [EVIDENCE.md](EVIDENCE.md).

Para dependencias y avisos por entorno consulta [R0-DEP-01](R0-DEP-01.md) y [ADR 003](ADR-003-dependencies.md).

Para la corrección posterior de los avisos altos frontend consulta [ADR 004](ADR-004-router-vite.md) y la unidad React Router/Vite de [EVIDENCE.md](EVIDENCE.md), que actualiza el estado residual descrito en R0-DEP-01.md.
