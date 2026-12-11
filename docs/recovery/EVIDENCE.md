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
