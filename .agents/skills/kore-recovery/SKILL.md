---
name: kore-recovery
description: Recupera una línea de trabajo de KORE Station o prepara un checkpoint Git verificable con evidencia y continuidad.
---

# Recuperación y release

1. Lee el estado y el índice de docs/recovery. Verifica la carpeta con `git rev-parse --show-toplevel` y contrasta HEAD, estado, worktrees y referencias con el remoto autorizado. Examina diferencias de árbol además de contar commits.
2. Para cada referencia ambigua, registra su base común, commits exclusivos y qué perdería el cambio propuesto. Conserva los artefactos del fundador y los archivos locales ignorados. Comprueba referencias estáticas, imports dinámicos y rutas públicas antes de una limpieza.
3. Anota SHA inicial, alcance y criterios en el estado antes de editar. Cierra cada unidad con comandos, resultado y limitaciones. Registra un ADR si cambia una decisión arquitectónica. Clasifica las cinco verificaciones siguiendo AGENTS.md.
4. Inspecciona el índice de Git y el rango que realmente viajará al remoto. Examina material sensible sin mostrar valores. Publica la rama autorizada, compara el SHA remoto y prepara el PR indicando qué cambios venían del histórico. Consulta checks y registra si siguen pendientes. Fusionar o desplegar exige autorización aplicable.
