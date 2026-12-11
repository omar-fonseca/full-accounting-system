# Plan maestro de recuperación

[DECIDIDO] El objetivo es operación híbrida. La evidencia de este repositorio cubre una etapa anterior en JavaScript y MongoDB. El fundador autorizó R0 y condicionó R0-UX a la aprobación de R0. Los gates posteriores describen trabajo futuro.

| Gate | Dependencia | Criterio GO y Definition of Done específica | Condición NO-GO |
| --- | --- | --- | --- |
| R0 · recuperación | Inventario de solo lectura | Carpeta y árboles contrastados, trabajo único preservado, fuentes indexadas, un escritor y procedimientos verificables, evidencia V1–V5 y checkpoint remoto. | Exposición de material sensible, pérdida de historia o hallazgo que comprometa la siguiente unidad. |
| R0-UX · presentación | R0 aprobado | Landing empresarial sin promesas sin respaldo, dos CTA útiles, acceso privado, tema claro/oscuro persistente en navegación y recarga, móvil, teclado y contraste AA aplicable comprobados. Verificar referencias antes de retirar medios. | Regresión de acceso o tema, activación sin contrato o recursos eliminados con consumidores. |
| R1 · seguridad | Diagnóstico R0 y alcance autorizado | Cerrar hallazgos críticos de identidad, transporte, reintentos y dependencias con pruebas de regresión y una revisión del riesgo residual. | Credenciales controlables por terceros, escrituras repetibles con efecto económico o riesgo crítico pendiente. |
| R2 · contratos | R1 y vocabulario aprobado | ADR, mapa de contextos, contratos públicos de Operations y reglas automáticas de dependencias verificadas sobre módulos reales. | Dos propietarios de la venta o dependencias del dominio en frameworks. |
| R3 · identidad y licencias | R1, R2 y documento 02 | Aprovisionamiento privado, invitación expirable de un uso, roles, licencias y pruebas de denegación entre organizaciones y estaciones. | Privilegios globales derivados de una membresía o políticas sin aprobar. |
| R4 · datos | Contratos R2–R3 y documento 03 | Ensayo con PostgreSQL 16 real, reconciliación de importes, membresías y volúmenes, reintento de migración y reversión probados. | Diferencias inexplicadas o retirada prematura de Mongoose. |
| R5 · núcleo operativo | R3–R4 | Turno autorizado, venta/pago/cierre transaccionales, reverso trazable y proyecciones por rol. Probar concurrencia y repetición de operaciones. | Doble efecto económico o edición silenciosa de un cierre. |
| R6 · combustible | R5 | Conciliar movimientos, existencias y volumen exacto por estación y periodo con datos de prueba conocidos. | Unidades, tolerancias o propietarios de datos indefinidos. |
| R7 · Finance y RegOps | R5–R6 | Subledger y vistas de Control Tower derivados de Operations, evidencia por ámbito y reglas regulatorias validadas por una persona. | Reglas sin fuente vigente o cifras divergentes de la venta canónica. |
| R8 · integraciones e híbrido | R4–R7 y contratos externos autorizados | Ensayar caída, reintento, reconciliación y recuperación local/central con autoridad única. | Duplicación tras desconexión o transmisión regulatoria sin permiso. |
| R9 · piloto | R1–R8 y documento 05 | Restauración probada, observabilidad, despliegue y rollback ensayados, acceso y piloto autorizados por el responsable. | Vulnerabilidad crítica abierta, recuperación sin ensayo o infraestructura facturable sin autorización. |

Cada cierre aplica la Definition of Done de [AGENTS.md](../../AGENTS.md), registra las cinco verificaciones en [EVIDENCE.md](EVIDENCE.md) y deja la siguiente acción en [EXECUTION_STATE.md](EXECUTION_STATE.md).
