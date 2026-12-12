---
name: kore-increment
description: Implementa incrementos de backend, frontend o datos de KORE desde requisitos observables y contratos de dominio.
---

# Incremento empresarial

Lee AGENTS.md y el gate activo. Escribe una ficha de requisitos con actor, alcance de organización y estación, estado inicial, resultado, excepción y prueba observable. Marca los detalles pendientes del documento del fundador que corresponda.

- **Dominio y backend.** Identifica el contexto dueño del dato. Traza ruta, autorización en servidor, servicio, persistencia y proyecciones. Sitúa la regla de negocio en dominio o servicio existente y valida los datos al cruzar el límite. Para cambios significativos, registra alternativa, consecuencias y condición de revisión en un ADR.
- **Datos.** Documenta unidad, precisión y redondeo. Comprueba venta canónica, transacción, idempotencia y reverso. Antes de cambiar persistencia, ensaya correspondencias, reconciliación y recuperación en datos de prueba. Conserva la lectura del formato anterior durante la transición.
- **Frontend.** Recorre navegación real y estados de carga, error y foco. Comprueba ancho móvil, teclado, contraste y continuidad de tema al recargar. Valida el origen de los datos que sustenta cada mensaje. Distingue un acceso informativo de una activación privada.
- **Iteración.** Para una regresión, escribe el caso que falla, aplica el cambio mínimo y ejecuta las pruebas del llamador habitual. Incluye negativas entre estaciones y organizaciones cuando cambie autorización. Registra validación y siguiente acción en docs/recovery.
