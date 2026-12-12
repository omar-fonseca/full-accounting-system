# Evidencia de recuperación

## KORE-RECOVERY-2026 · R0 · 11 de diciembre de 2026

**Objetivo y criterio.** Recuperar una base verificable y procedimientos portables, sin alterar la ejecución del producto. La unidad documental se puede publicar por separado. R0-UX depende del dictamen del gate. Alcance de edición limitado a documentación, skills y adaptadores. La aceptación del producto exige resolver los hallazgos de seguridad e integridad.

### Inventario reproducible

| Comprobación | Resultado observado |
| --- | --- |
| Ruta, estado, remoto | Carpeta original del Escritorio verificada. Al inicio, árbol limpio en `wip/preserve-main-2026-10-20`, SHA `591946de4d85841c1cff92928a62fef45106eb3c`. Un worktree adicional preexistente en detached HEAD `042a5c5`. Origin corresponde al repositorio autorizado. |
| GitHub | `git ls-remote --heads origin` mostró siete ramas. Main remoto y HEAD en `042a5c5af2b82d8a3f49838095fb488c538f3cc0`. Los archivos legacy e IAM remotos coinciden con `591946d` y `686d97b034fbc4f8097a2e2375ccc183f16b80ac`. |
| Ascendencia | `git rev-list --left-right --count` dio 5/2 para baseline/main remoto, 14/1 para baseline/IAM y 0/11 para main local/main remoto. `git diff 6f1dd1e origin/main` vacío. Las ramas feature locales y las dos agents/error-eaddrinuse están contenidas en main remoto. Las dos ramas agents apuntan al mismo commit. Se preservaron todas las referencias. |
| Integridad | `git fsck --full --strict` terminó con código 0 y reportó árboles y blobs colgantes. Se conservaron intactos. |
| Fuentes | AGENTS.md, auditoría, índice histórico, rutas, servicios y workflow contrastados. Registro de fuentes definitivas pendientes en [INDEX.md](INDEX.md). La auditoría IAM alternativa y su implementación viven en otra línea. |
| UI y recursos | La landing, login y dashboard tienen importación diferida en App.jsx. BrandMotionSection construye rutas públicas para dos vídeos y un póster. Los tres vídeos versionados suman 5.691.932 bytes. Un import textual ausente por sí solo no demuestra que un recurso sea prescindible. |
| Correcciones ya recuperadas | `05c9107` retiró el archivo de cookies. El blob de ese archivo alcanzable desde main tiene cabecera y cero entradas. `28f14e5` incorporó membresías, alcance de ventas y pruebas. `292eadd` recuperó frontend, `49296ff` gobierno y CI, `591946d` medios. |
| Seguridad del checkpoint | Revisión de rutas versionadas, ignoradas y contenido de texto para firmas de claves privadas, tokens de proveedor, JWT y URI con credenciales. La coincidencia de URI en backend/.env.example tiene marcadores de ejemplo. Los dos archivos .env y el archivo local de cookies están ignorados. Comprobación acotada a las firmas inspeccionadas. |

### Verificaciones del bloque

| Control | Resultado | Evidencia y límite |
| --- | --- | --- |
| V1 · Arquitectura y dependencias | FALLIDO | Arquitectura y bases identificadas. Los dos paquetes tienen lockfile. npm audit del backend, incluyendo dependencias de desarrollo, informó 27 paquetes afectados por severidad agregada: 20 moderados, 2 altos y 5 críticos. Falta distinguir alcance productivo y fijar versiones compatibles. Auditoría online del frontend BLOQUEADA por la revisión automática del envío de su inventario a npm. gh local carecía de sesión para consultar Dependabot. |
| V2 · Calidad y mantenibilidad | APROBADO | Ambos comandos lint salieron con 0. El frontend reportó un aviso previo de Fast Refresh en AuthContext.jsx:116. Se compararon los cuerpos de los tres pares de perfiles antes de trasladarlos. Eran equivalentes tras normalizar saltos de línea. Los seis adaptadores apuntan ahora a tres guías. |
| V3 · Seguridad y autorización | FALLIDO | Gestión de credenciales individuales y selección de destino HTTP pendientes. Véanse los hallazgos de abajo. El acceso de administración en esta base pasa por authenticate y authorize. |
| V4 · Testing y regresiones | APROBADO | Con dependencias locales existentes, `npm test` en backend pasó 9 suites y 164 pruebas. Vite compiló 3097 módulos con salida separada en caché. Node local 24.22.3, npm 11.19.1, CI configurada con Node 22. Alcance limitado a suite y build existentes. E2E, PostgreSQL real y despliegue NO EJECUTADOS. |
| V5 · Integridad y rendimiento | FALLIDO | La creación de ventas carece de protección demostrada ante reenvío después de resultado incierto. Integridad Git comprobada. Rendimiento bajo carga y concurrencia con base real NO EJECUTADOS. |

**Dictamen.** Checkpoint documental apto para revisión. R0 queda en NO-GO para R0-UX. El transporte compartido afecta al propio login, y los controles observados de credenciales y ventas incumplen invariantes empresariales. No se observaron efectos reales en cuentas ni ventas durante la auditoría.

### Hallazgos que bloquean el avance

| ID y SHA de código | Evidencia | Impacto | Criterio de cierre |
| --- | --- | --- | --- |
| R0-SEC-01 · `591946d` | backend/src/services/usuarioService.js:65 y :96–118, ruta de actualización en backend/src/routes/authUsuarios.js:26 | El gestor proporciona la contraseña inicial. La actualización permite modificar email o contraseña globales para usuarios gestionables si el servicio no encuentra membresía en otra organización. Afecta al control individual incluso entre estaciones de la misma organización. | Probar denegación del cambio de credenciales ajenas en la misma estación, otra estación y otra organización. Verificar aprovisionamiento o recuperación privada aprobados. |
| R0-SEC-02 · `591946d` | frontend/src/services/apiClient.js:53–68 | Ante ciertos errores de red el cliente prueba otras bases con la configuración de la solicitud, también durante autenticación. El destino puede diferir del seleccionado para ese entorno. | Fijar origen por entorno. Verificar que las solicitudes sensibles permanecen en el origen configurado ante un fallo de transporte. |
| R0-DATA-01 · `591946d` | frontend/src/features/dashboard/services/salesService.js:20, frontend/src/services/apiClient.js:68, backend/src/services/salesService.js:64 | Una respuesta perdida puede provocar una repetición de la escritura. El servicio persiste con Venta.create. Los índices visibles en el modelo no protegen la identidad de una operación lógica. | Ensayar respuesta perdida y reintento en una base de prueba. Comprobar exactamente una venta y un efecto económico por clave y ámbito. |
| R0-DEP-01 · `591946d` | backend/package-lock.json, informe npm audit | El árbol de dependencias contiene resultados críticos. La severidad agregada requiere triage por paquete, versión, uso en ejecución y ruta alcanzable. | Documentar cada aviso crítico, cambio compatible o mitigación justificada y repetir pruebas y auditoría en el lockfile resultante. |

### Portabilidad y ejecución comprobada

Codex CLI 0.174.0-alpha.17 enumeró las tres skills habilitadas con ámbito repo mediante `skills/list` desde la carpeta original. Se probaron la lectura de sus rutas y el procedimiento de comparación de referencias contra GitHub. Se analizaron los tres adaptadores Codex con TOML y los tres de Cursor con el parser YAML instalado en backend. Los tres frontmatter de skills validaron nombre y descripción con ese parser. La utilidad Python quick_validate no pudo cargar PyYAML en los intérpretes locales disponibles. El listado config/read no devolvió roles kore. La invocación nativa de los revisores en cada IDE queda pendiente. Claude Code, Cursor y Antigravity no figuraban en PATH con los nombres de CLI comprobados. La documentación oficial y los enlaces permiten uso manual desde el índice.

## Unidad R0-SEC-02 y R0-DATA-01 · 11 de diciembre de 2026

Base f6cd2cea8bfe28854d85d870af9d98734a71bf9c en refactor/kore-recovery-foundation, rama del PR #5 en borrador. Requisitos y criterios registrados previamente en EXECUTION_STATE.md. Diseño documentado en [ADR 002](ADR-002-sale-retry.md). Implementación incremental en transporte, hook de ventas y persistencia existente. La autorización y la aritmética monetaria siguen interviniendo en el recorrido HTTP.

| Verificación del incremento | Resultado | Evidencia |
| --- | --- | --- |
| V1 · Arquitectura y dependencias | APROBADO | Reutiliza Axios, Mongoose, Express y Jest. Idempotencia atómica en el documento de venta y su índice _id. Sin dependencias npm nuevas. CI incorpora un servicio MongoDB para la prueba de persistencia. |
| V2 · Calidad | APROBADO | Lint backend y frontend con salida 0. Frontend conserva el aviso previo de Fast Refresh de AuthContext.jsx:116. |
| V3 · Seguridad | APROBADO | Pruebas de entorno, URL de producción inválida, destino externo rechazado y mismo destino tras dos fallos de login. Un reenvío sin membresía vuelve a recibir 403. |
| V4 · Regresiones | APROBADO | npm test en backend con SALES_TEST_MONGO_URI pasó 167 pruebas en 10 suites. npm test en frontend pasó 3 pruebas. Build Vite aprobado con 3097 módulos. La prueba del hook usa dobles de hooks React para verificar el contrato de operación. Navegación y ciclo de vida React completos quedan fuera de esta comprobación. |
| V5 · Integridad y rendimiento | APROBADO | MongoDB real 8.0.40, carpeta temporal y base aleatoria exclusiva. Respuesta cortada por HTTP después de guardar, ocho reenvíos, una venta y suma 2000 centavos. Ocho primeras solicitudes concurrentes conservan un solo ID. Distinta clave crea otra operación, otra estación conserva su ámbito y contenido incompatible recibe 409. Venta histórica sin metadatos legible. Carga sostenida pendiente. |

La suite utiliza el router y el servicio reales con persistencia Mongoose real. Los dobles de identidad simulan membresías para aislar este contrato. Al terminar elimina exclusivamente la base aleatoria creada para la prueba. El binario de MongoDB proviene de fastdl.mongodb.org y su SHA-256 coincide con el manifiesto oficial 24f564e8287ffde78bf7504452ca077f81e3f9f80412fac52b278691da9b2720.

Para reproducir, inicia un MongoDB aislado y configura SALES_TEST_MONGO_URI antes de npm test en backend, junto con NODE_ENV=test y una clave JWT exclusiva de pruebas. Al omitir la URI, Jest informa tres pruebas de integración omitidas. GitHub Actions suministra la URI del servicio. En frontend ejecuta npm test, npm run lint y npm run build con VITE_API_URL_PROD configurada.

R0-SEC-02 y R0-DATA-01 quedan corregidos dentro del contrato de operación explícita documentado. Continúan R0-SEC-01, R0-DEP-01 y la obtención de las fuentes definitivas. El dictamen global de R0 conserva NO-GO para R0-UX. El cliente conserva la clave durante el montaje del hook. Tras una recarga, reconciliar el resultado incierto requiere el flujo durable posterior.

Checkpoint correctivo publicado en faea71191ec0f8980211efe8b914c83c734694a7 y comprobado en la rama remota. El PR #5 permanecía abierto en borrador. El resultado local de las pruebas consta arriba.

## Unidad R0-SEC-01 · actualización de credenciales · 11 de diciembre de 2026

Base 8540d1fdf81162907cac888c794ed2450373a439, rama refactor/kore-recovery-foundation, PR #5 en borrador. El endpoint PUT /auth/usuario/:id permite al gestor editar nombre y rol según su alcance. Antes podía modificar email y contraseña de otra identidad si carecía de membresías fuera de su organización.

[DECIDIDO] La gestión administrativa rechaza la presencia de email o password, incluyendo valores vacíos o nulos, antes de mutar el usuario o su membresía. La comprobación reside en usuarioService.updateMember y cubre también llamadas internas. Autenticación, rol y pertenencia a la estación preceden a la operación. Los campos válidos de credenciales reciben 403 y los payloads inválidos siguen sujetos a validación HTTP. Se conserva el 404 para objetivos fuera de estación.

[DECIDIDO] El mismo endpoint rechaza cambiar las credenciales propias del gestor. Su sesión de administración carece de la reautenticación que requiere una operación personal. El controlador conserva los campos recibidos para que el servicio distinga ausencia de un campo y presencia con valor vacío. La actualización permitida de nombre y rol mantiene sus controles.

| Verificación | Resultado | Evidencia |
| --- | --- | --- |
| V1 · Arquitectura y dependencias | APROBADO | Regla en servicio existente, reutilización de middleware y validadores. Sin nuevas dependencias. |
| V2 · Calidad | APROBADO | Lint backend con salida 0. Se eliminó la excepción basada en membresías de otra organización y la escritura de credenciales desde updateMember. |
| V3 · Seguridad y autorización | APROBADO | Pruebas HTTP con router, controlador y servicio reales. Denegación para ADMIN y PROPIETARIO, usuario compartido, objetivo de otra estación u organización, estación sin acceso, roles OPERARIO/CONTADOR y sesión ausente. Se verifican ausencia de escrituras, preservación de email, contraseña, sesión, nombre y rol ante un payload mixto rechazado. Persistencia e identidad utilizan dobles en estas pruebas. |
| V4 · Testing y regresiones | APROBADO | Antes de implementar, las suites focalizadas detectaron 10 fallos de la política nueva. Tras corregir, npm test -- --silent pasó 180 pruebas y omitió las 3 de ventas con MongoDB por falta de URI local. Lint aprobado. CI conserva el servicio MongoDB para ejecutar esas tres pruebas. |
| V5 · Integridad y rendimiento | APROBADO | La operación denegada ocurre antes de cualquier save del usuario o membresía. La prueba positiva conserva nombre y rol autorizados. Se elimina una consulta de membresías externas para la comprobación de credenciales. Rendimiento bajo carga NO EJECUTADO. |

R0-SEC-01 queda corregido en la actualización de identidades existentes. El alta inicial de un usuario aún acepta una contraseña elegida por el gestor. La activación privada, el cambio personal con reautenticación y la recuperación de credenciales requieren el contrato de R1/R3 y permanecen pendientes. Este incremento cubre la modificación administrativa solicitada. R0 mantiene NO-GO global por esos pendientes, R0-DEP-01 y fuentes finales ausentes.

## R0-DEP-01 · dependencias · 11 de diciembre de 2026

Base 67cc77cafb1bfe4c98dd41c55e9f5979bdcca5a0. El inventario y la clasificación de todos los paquetes afectados inicialmente, con sus versiones, entorno y avisos residuales, están en [R0-DEP-01.md](R0-DEP-01.md). Las decisiones de actualización figuran en [ADR 003](ADR-003-dependencies.md).

| Árbol auditado | Antes | Después | Después con omit=dev |
| --- | --- | --- | --- |
| Backend | 5 críticos, 2 altos, 20 moderados | 18 moderados | Cero avisos |
| Frontend | 2 críticos, 15 altos, 7 moderados, 2 bajos | 2 altos, 4 moderados, 2 bajos | 2 altos, 2 moderados |

La actualización dentro de los rangos existentes corrigió cross-spawn, proxy-addr, form-data y otros avisos. Resolver la cadena del driver y tar requirió pasar a Mongoose 9.13.4 con MongoDB 7.9.1 y bcrypt 6.0.0. Se adaptó el hook de usuario a async sin next y se verificó lectura y guardado de identidades históricas con un hash sintético generado usando bcrypt 5.1.1.

| Verificación | Resultado | Evidencia |
| --- | --- | --- |
| V1 · Arquitectura y dependencias | APROBADO | Versiones declaradas y lockfiles coherentes. Mongoose usa el driver de su rango soportado. Node 24.22.3 local y Node 22 del workflow satisfacen los mínimos. Instalaciones npm ci reproducidas para ambos paquetes. |
| V2 · Calidad | APROBADO | Lint backend y frontend con salida 0. Persiste el aviso previo de Fast Refresh del frontend. Diff comprobado. |
| V3 · Seguridad | FALLIDO | Cero críticos en ambos árboles y cero avisos productivos del backend. Persisten avisos altos frontend en React Router y Vite. El gate global requiere su resolución o análisis adicional antes de piloto. |
| V4 · Testing y regresiones | APROBADO | 185 pruebas backend en 11 suites con MongoDB 8.0.40 real, 3 frontend, lint y build Vite de 3106 módulos. Verificación de hash bcrypt5 con bcrypt6, modelo real de usuario, aislamiento, respuesta perdida y concurrencia de ventas. |
| V5 · Integridad y rendimiento | APROBADO | Documentos históricos legibles, hash conservado al editar nombre, contraseña anterior verificable, nuevas contraseñas hasheadas y ventas sin duplicación en los reenvíos probados. Carga sostenida NO EJECUTADA. |

Durante la validación se detectó NODE-7832, un fallo del handshake del driver bajo el entorno de Jest. Se aplicó runtimeAdapters.os con el módulo real node:os en la conexión de la suite, según el workaround del fabricante. La conexión directa fuera de Jest y la suite con el adaptador completaron correctamente. [Incidencia oficial](https://jira.mongodb.org/browse/NODE-7832).

Las críticas detectadas quedan corregidas. Permanecen 18 moderados de herramientas backend y 8 avisos frontend. Su resolución completa, la activación privada y los documentos definitivos del fundador mantienen R0 en NO-GO global. Los checks de GitHub deben evaluarse contra el SHA publicado de este incremento.

## React Router y Vite · avisos altos frontend · 11 de diciembre de 2026

Base 108c4e0d888b7b7ab1fb621d32e8c2e606d5ab12. React Router 7.18.7, Vite 8.4.2 y plugin-react 6.3.1 sustituyen las versiones afectadas. Se conserva React 18 y el modo declarativo. Vite pasa a devDependencies y se retira el plugin SWC sin consumidores que exigía el peer Vite antiguo. Se añade react-test-renderer 18.3.1 exclusivamente para verificar la interacción de componentes con el router real. [ADR 004](ADR-004-router-vite.md).

| Verificación | Resultado | Evidencia |
| --- | --- | --- |
| V1 · Arquitectura y dependencias | APROBADO | npm ls sin dependencias inválidas. Node 22 del workflow satisface el mínimo 22.12 del toolchain. npm ci completado durante el incremento. El último paquete de pruebas se instaló con su lockfile actualizado. |
| V2 · Calidad | APROBADO | Lint sin errores. Permanece el aviso previo Fast Refresh en AuthContext.jsx:116. Diff comprobado. |
| V3 · Seguridad | APROBADO | npm audit pasó de 2 altos, 4 moderados y 2 bajos a solo 2 bajos, ESLint y plugin-kit. React Router, Vite y sus dependencias afectadas ya no figuran en el reporte. El alto del router afectaba al cliente; los de Vite/esbuild correspondían al toolchain y sus servidores. |
| V4 · Testing y regresiones | APROBADO | npm test pasa 4 pruebas. La prueba nueva monta los componentes reales de identidad/login/protección con React Test Renderer y MemoryRouter. Comprueba login inválido con mensaje, login ADMIN con redirección, restauración de sesión mediante auth/me, rechazo de OPERARIO al panel, acceso informativo y regreso al login sin registro público. Build Vite 8 aprobado, 2877 módulos. |
| V5 · Datos y rendimiento | NO APLICA JUSTIFICADO | Incremento limitado a dependencias y pruebas frontend. La prueba utiliza datos sintéticos en memoria. Sin cambios de esquema ni operaciones de persistencia. Carga y rendimiento real NO EJECUTADOS. |

La prueba de navegador fue BLOQUEADA. El acceso a localhost:5178 recibió una denegación explícita del control de permisos del navegador. Se detuvo ese recorrido y se verificaron los componentes en memoria con un adaptador Axios sintético. La inspección visual, historial del navegador y recarga real quedan pendientes. La prueba de sesión utiliza desmontaje y montaje de componentes. No equivale a una prueba de autenticación del servidor ni a un recorrido E2E con backend.

La landing conserva enlaces históricos a /servicios y /contactos que todavía carecen de rutas declaradas en App.jsx. Esta limitación precede al incremento y pertenece al bloque R0-UX. La prueba de este incremento cubre los recorridos de acceso existentes y declarados.

PostgreSQL 16 y Drizzle siguen siendo el destino de R4. Este bloque valida navegación sin base de datos. El uso previo de MongoDB correspondió a preservar y verificar el comportamiento AS-IS durante la recuperación. Los gates de migración requieren las fuentes y criterios del plan maestro.
