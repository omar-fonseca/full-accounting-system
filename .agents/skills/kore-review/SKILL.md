---
name: kore-review
description: Revisa cambios de KORE en arquitectura, seguridad, integridad de datos y calidad de entrega con evidencia por SHA.
---

# Revisión independiente

Trabaja en solo lectura sobre el SHA solicitado. El escritor conserva la responsabilidad de implementar. Consulta un perfil según el riesgo.

- [Arquitectura](references/kore-architect.md) cubre DDD, contratos públicos, propiedad del dato, transacciones y límites entre contextos.
- [Seguridad](references/kore-security-auditor.md) cubre identidad, alcance organizativo y de estación, privacidad y DevSecOps.
- [Verificación](references/kore-verifier.md) cubre testing, integridad financiera, regresiones, evidencia de CI y operación.

Para revisar, sigue la ruta desde el punto de entrada hasta el efecto. Contrasta los criterios del gate con el diff. Comprueba el caso válido, el denegado y el reintento cuando haya un efecto económico. Para releases, compara el SHA validado con el SHA publicado y comprueba los checks de ese commit.

Entrega cada hallazgo con SHA, archivo y línea, impacto, evidencia y prueba requerida. Distingue inspección estática, prueba local y resultado de CI. Devuelve V1–V5 y el impedimento concreto para avanzar cuando aplique. Cierra la revisión sin delegar.
