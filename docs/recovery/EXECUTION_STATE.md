# Estado de ejecución

## KORE-RECOVERY-2026 · 11 de diciembre de 2026

| Campo | Estado |
| --- | --- |
| Gate actual | R0. Unidad de inventario y gobierno publicada en GitHub. Gate funcional en NO-GO por seguridad e integridad. |
| Último bloque aprobado | Pruebas de regresión de la base y compilación local. Ningún gate de producto aprobado. |
| Rama de recuperación | `refactor/kore-recovery-foundation` en la carpeta original del Escritorio. |
| SHA inicial local y referencia remota verificada | `591946de4d85841c1cff92928a62fef45106eb3c` en archive/legacy-2026-11. Main remoto observado en `042a5c5af2b82d8a3f49838095fb488c538f3cc0`. |
| Tareas finalizadas | Comparación de ramas y worktrees, fsck, inventario de fuentes, hallazgos priorizados, README, plan maestro, ADR, perfiles compartidos y skills portables. |
| Verificaciones | 164 pruebas en 9 suites, lint en ambos paquetes, build del frontend, consulta de avisos del backend y descubrimiento real de tres skills por Codex. |
| Checkpoint publicado | `bb4c71ef33d81953ff4a74e25f36b53d36d8a756` verificado con git ls-remote en la rama de recuperación. |
| Unidad correctiva | R0-SEC-02 y R0-DATA-01 implementados y probados desde `f6cd2ce`. El [PR #5](https://github.com/omar-fonseca/full-accounting-system/pull/5) está abierto en borrador hacia main. |
| Bloqueantes | Aprovisionamiento inicial de credenciales, reautenticación personal y avisos residuales bajos de herramientas frontend y moderados de desarrollo backend. Faltan las fuentes 01–05 finales. Auditoría de dependencias del frontend e invocación nativa de revisores pendientes. |
| Siguiente acción técnica | Resolver el aprovisionamiento privado y la reautenticación según los contratos de IAM. Los avisos altos de React Router/Vite están corregidos. Definir activación privada y reautenticación personal en R1/R3 según autorización. R0-UX requiere reevaluar los cinco controles. |

Para conocer el último SHA del documento sin autorreferencias, ejecuta `git rev-parse HEAD` y contrasta con `git ls-remote origin refs/heads/refactor/kore-recovery-foundation`. Consulta [EVIDENCE.md](EVIDENCE.md) para el detalle y [INDEX.md](INDEX.md) para las fuentes por responsabilidad.

## Unidad correctiva · alcance y aceptación

El usuario autorizó el cliente HTTP del frontend y la creación de ventas en Operations. El login debe utilizar un único destino por entorno incluso ante fallos. Cada nueva venta requiere una clave creada por el cliente y conservada al reintentar. El servidor valida identidad, rol y estación en todos los intentos. Un reenvío con los mismos datos devuelve la venta original y uno incompatible produce conflicto. Comprobar con MongoDB aislado, respuesta perdida después de guardar, concurrencia y lectura de ventas históricas. Riesgos principales: carrera entre instancias y clientes antiguos que omitan la clave.

Resultado del incremento autorizado: 167 pruebas backend con MongoDB real, 3 pruebas frontend y lint de ambos paquetes aprobados. Contrato y límites en ADR-002-sale-retry.md. Incremento publicado en faea71191ec0f8980211efe8b914c83c734694a7, verificado con git ls-remote sobre la rama del PR. El PR #5 conserva estado abierto y borrador, comprobado por API de GitHub. Los resultados de CI se consultan sobre el SHA final.

## R0-SEC-01 · actualización corregida

Base 8540d1fdf81162907cac888c794ed2450373a439. Corregir la actualización administrativa de email y contraseña globales. Aceptación: el endpoint rechaza los campos sensibles antes de mutar nombre, rol o usuario, cualquiera que sea el número de membresías. Probar administradores y propietarios, misma estación, otra estación, otra organización, sesión inválida y operaciones permitidas. Las credenciales propias requieren un flujo personal con reautenticación pendiente de R1/R3. El aprovisionamiento inicial conserva su contrato actual y se evaluará por separado.

Resultado local de R0-SEC-01: 180 pruebas backend y lint aprobados, 3 pruebas MongoDB omitidas localmente por falta de URI. Evidencia de denegaciones y alcance en EVIDENCE.md. La publicación y los checks se verificarán sobre el SHA final del PR #5.

## R0-DEP-01 · críticas corregidas

Base 67cc77cafb1bfe4c98dd41c55e9f5979bdcca5a0. Auditar backend y frontend por entorno, actualizar lockfiles dentro de contratos compatibles y comprobar instalación reproducible, lint, pruebas y build. Registrar avisos que requieran cambio mayor o carezcan de parche compatible. Conservar el PR #5 en borrador.

Resultado R0-DEP-01: ambos árboles sin críticos y backend omit=dev sin avisos. npm ci en ambos paquetes, 185 pruebas backend con MongoDB real, 3 frontend, lint y build aprobados. Matriz de versiones y alcance en R0-DEP-01.md. Mongoose y bcrypt cambiaron de versión mayor con adaptación y comprobación de compatibilidad histórica. Permanecen avisos residuales documentados. Publicar este incremento y comprobar SHA remoto y checks del PR #5 en borrador.

## Frontend · Router y Vite · avisos altos corregidos

Base 108c4e0d888b7b7ab1fb621d32e8c2e606d5ab12. Actualizar React Router y Vite a versiones parcheadas y plugins compatibles, comprobar acceso privado, modos login/invitación, navegación y compilación. Retirar el plugin SWC que carece de consumidores y entra en conflicto con Vite actualizado. PostgreSQL 16/Drizzle sigue siendo la arquitectura objetivo del gate R4. Este bloque frontend utiliza respuestas sintéticas de autenticación para probar navegación y evita operaciones de persistencia.

Resultado del bloque frontend: 4 pruebas, lint y build aprobados. Solo 2 avisos bajos frontend. Login y rutas protegidas comprobados en componentes reales con datos sintéticos. Navegador localhost bloqueado por denegación del permiso de origen. PostgreSQL/Drizzle continúa en R4. Consultar ADR-004-router-vite.md y EVIDENCE.md para el alcance. Publicar y verificar los checks del PR #5 manteniendo borrador.
