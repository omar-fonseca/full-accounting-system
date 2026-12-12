# R0-DEP-01 · alcance productivo y actualización

Base 67cc77cafb1bfe4c98dd41c55e9f5979bdcca5a0. Auditoría consultada el 11 de diciembre de 2026 en el registro público de npm. Los conteos son paquetes afectados, incluyendo propagación por dependencia. Una misma causa puede aparecer en varios paquetes. El estado de remediación se refiere al inventario de avisos consultado.

Se ejecutaron npm audit --json y npm audit --omit=dev --json. La etiqueta prod del lockfile identifica paquetes instalados sin dependencias de desarrollo. El alcance real se contrastó con imports y scripts del repositorio. Vite está declarado como dependencia productiva, aunque sirve al build o preview. En un despliegue estático, los paquetes de herramientas no se ejecutan en el navegador.


## backend

Antes se detectaron 5 críticos, 2 altos, 20 moderados y 0 bajos. Después quedan 0 críticos, 0 altos, 18 moderados y 0 bajos. Con omit=dev quedan 0 críticos, 0 altos, 0 moderados y 0 bajos.

| Paquete afectado inicialmente | Severidad inicial | Versiones antes → después | Alcance | Estado actual |
| --- | --- | --- | --- | --- |
| @jest/core | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| @jest/expect | moderate | 30.4.1 → 30.5.2 | Desarrollo / pruebas | moderate |
| @jest/globals | moderate | 30.4.1 → 30.5.2 | Desarrollo / pruebas | moderate |
| @jest/reporters | moderate | 30.4.1 → 30.5.2 | Desarrollo / pruebas | moderate |
| @jest/transform | moderate | 30.4.1 → 30.5.2 | Desarrollo / pruebas | moderate |
| @mapbox/node-pre-gyp | high | 1.0.11 → retirado | Instalación bcrypt / cadena de suministro | Sin aviso detectado |
| babel-jest | moderate | 30.4.1 → 30.5.2 | Desarrollo / pruebas | moderate |
| babel-plugin-istanbul | moderate | 7.0.1 → 8.0.2 | Desarrollo / pruebas | moderate |
| body-parser | high | 1.20.8 → 1.20.9 | Ejecución API | Sin aviso detectado |
| cross-spawn | critical | 7.0.6 → 7.1.2 | Desarrollo / pruebas | Sin aviso detectado |
| glob | moderate | 10.5.0, 7.2.3 → 10.5.0, 13.0.7 | Ejecución API | moderate |
| jest | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-circus | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-cli | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-config | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-resolve-dependencies | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-runner | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-runtime | moderate | 30.4.2 → 30.5.2 | Desarrollo / pruebas | moderate |
| jest-snapshot | moderate | 30.4.1 → 30.5.2 | Desarrollo / pruebas | moderate |
| minimatch | moderate | 9.0.9 → 10.2.6, 3.1.5, 9.0.9 | Desarrollo / pruebas | moderate |
| mongodb | critical | 6.20.0 → 7.9.1 | Ejecución API | Sin aviso detectado |
| mongoose | critical | 8.24.4 → 9.13.4 | Ejecución API | Sin aviso detectado |
| proxy-addr | critical | 2.0.7 → 2.0.8 | Ejecución API | Sin aviso detectado |
| qs | moderate | 6.16.0 → 6.16.3 | Ejecución API | Sin aviso detectado |
| rimraf | moderate | 3.0.2 → retirado | Instalación bcrypt / cadena de suministro | Sin aviso detectado |
| tar | critical | 6.2.1 → retirado | Instalación bcrypt / cadena de suministro | Sin aviso detectado |
| test-exclude | moderate | 6.0.0 → 7.0.2 | Desarrollo / pruebas | moderate |

### Avisos residuales

- @jest/core (moderate). Severidad propagada desde @jest/reporters, @jest/transform, jest-config, jest-resolve-dependencies, jest-runner, jest-runtime, jest-snapshot.
- @jest/expect (moderate). Severidad propagada desde jest-snapshot.
- @jest/globals (moderate). Severidad propagada desde @jest/expect.
- @jest/reporters (moderate). Severidad propagada desde @jest/transform, glob.
- @jest/transform (moderate). Severidad propagada desde babel-plugin-istanbul.
- babel-jest (moderate). Severidad propagada desde @jest/transform, babel-plugin-istanbul.
- babel-plugin-istanbul (moderate). Severidad propagada desde test-exclude.
- glob (moderate). [Glob: AbortSignal cancellation bypass allows post-timeout filesystem traversal](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4). [Glob : `ignore` patterns lack the braceExpandMax limit applied to `pattern`](https://github.com/advisories/GHSA-qxr8-q827-836c). [Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).
- jest (moderate). Severidad propagada desde @jest/core, jest-cli.
- jest-circus (moderate). Severidad propagada desde @jest/expect, jest-runtime, jest-snapshot.
- jest-cli (moderate). Severidad propagada desde @jest/core, jest-config.
- jest-config (moderate). Severidad propagada desde babel-jest, glob, jest-circus, jest-runner.
- jest-resolve-dependencies (moderate). Severidad propagada desde jest-snapshot.
- jest-runner (moderate). Severidad propagada desde @jest/transform, jest-runtime.
- jest-runtime (moderate). Severidad propagada desde @jest/globals, @jest/transform, glob, jest-snapshot.
- jest-snapshot (moderate). Severidad propagada desde @jest/transform.
- minimatch (moderate). [minimatch has potential denial of service via globparts amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249). [minimatch: minimatch.escape() output matches more or less than the literal input](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- test-exclude (moderate). Severidad propagada desde glob, minimatch.

## frontend

Antes se detectaron 2 críticos, 15 altos, 7 moderados y 2 bajos. Después quedan 0 críticos, 2 altos, 4 moderados y 2 bajos. Con omit=dev quedan 0 críticos, 2 altos, 2 moderados y 0 bajos.

| Paquete afectado inicialmente | Severidad inicial | Versiones antes → después | Alcance | Estado actual |
| --- | --- | --- | --- | --- |
| @babel/core | low | 7.26.0 → 7.29.19 | Desarrollo / pruebas | Sin aviso detectado |
| @babel/helpers | moderate | 7.26.0 → 7.29.19 | Desarrollo / pruebas | Sin aviso detectado |
| @babel/runtime | moderate | 7.26.0 → 7.29.19 | Cliente o dependencia instalada con prod | Sin aviso detectado |
| @eslint/plugin-kit | low | 0.2.2 → 0.2.8 | Desarrollo / pruebas | low |
| @humanfs/node | moderate | 0.16.6 → 0.16.8 | Desarrollo / pruebas | Sin aviso detectado |
| @remix-run/router | high | 1.21.0 → 1.23.4 | Cliente o dependencia instalada con prod | Sin aviso detectado |
| ajv | moderate | 6.12.6 → 6.15.0 | Desarrollo / pruebas | Sin aviso detectado |
| axios | high | 1.7.7 → 1.22.0 | HTTP Axios; form-data y follow-redirects corresponden a adaptador Node | Sin aviso detectado |
| brace-expansion | high | 1.1.11 → 1.1.22 | Desarrollo / pruebas | Sin aviso detectado |
| browserslist | high | 4.24.2 → 4.29.6 | Desarrollo / pruebas | Sin aviso detectado |
| cross-spawn | critical | 7.0.5 → 7.1.2 | Desarrollo / pruebas | Sin aviso detectado |
| esbuild | moderate | 0.21.5 → 0.21.5 | Build / servidor dev / preview | moderate |
| flatted | high | 3.3.1 → 3.6.1 | Desarrollo / pruebas | Sin aviso detectado |
| follow-redirects | moderate | 1.15.9 → 1.16.3 | HTTP Axios; form-data y follow-redirects corresponden a adaptador Node | Sin aviso detectado |
| form-data | critical | 4.0.1 → 4.0.7 | HTTP Axios; form-data y follow-redirects corresponden a adaptador Node | Sin aviso detectado |
| js-yaml | high | 4.1.0 → 4.3.3 | Desarrollo / pruebas | Sin aviso detectado |
| lodash | high | 4.17.21 → 4.18.1 | Cliente o dependencia instalada con prod | Sin aviso detectado |
| minimatch | high | 3.1.2 → 3.1.5 | Desarrollo / pruebas | Sin aviso detectado |
| nanoid | high | 3.3.7 → 3.3.20 | Cliente o dependencia instalada con prod | Sin aviso detectado |
| postcss | high | 8.4.47 → 8.5.35 | Build / servidor dev / preview | Sin aviso detectado |
| react-router | high | 6.28.0 → 6.30.6 | Cliente o dependencia instalada con prod | high |
| react-router-dom | high | 6.28.0 → 6.30.6 | Cliente o dependencia instalada con prod | moderate |
| rollup | high | 4.24.4 → 4.70.2 | Build / servidor dev / preview | Sin aviso detectado |
| source-map-js | high | 1.2.1 → 1.3.0 | Build / servidor dev / preview | Sin aviso detectado |
| vite | high | 5.4.10 → 5.4.21 | Build / servidor dev / preview | high |
| yaml | moderate | 1.10.2 → 1.10.3 | Cliente o dependencia instalada con prod | Sin aviso detectado |

### Avisos residuales

- @eslint/plugin-kit (low). [@eslint/plugin-kit is vulnerable to Regular Expression Denial of Service attacks through ConfigCommentParser](https://github.com/advisories/GHSA-xffm-g5w8-qvg7).
- @vitejs/plugin-react (moderate). Severidad propagada desde vite.
- @vitejs/plugin-react-swc (moderate). Severidad propagada desde vite.
- esbuild (moderate). [esbuild enables any website to send any requests to the development server and read the response](https://github.com/advisories/GHSA-67mh-4wv8-2f99).
- eslint (low). Severidad propagada desde @eslint/plugin-kit.
- react-router (high). [React Router: Open redirect via backslash in <Link> and useNavigate (CVE-2025-68470 bypass)](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6). [React Router: Arbitrary Constructor Injection via deserializeErrors() in React Router SSR Hydration](https://github.com/advisories/GHSA-337j-9hxr-rhxg). [React Router: Open redirect via tab character in redirect() paths — bypass of the CVE-2026-53669 / CVE-2026-40181 normalization](https://github.com/advisories/GHSA-7m2v-44vx-v55w). [React Router: Polynomial-time ReDoS in matchPath and matchRoutes trailing-slash handling](https://github.com/advisories/GHSA-x8j4-g9rr-8j87).
- react-router-dom (moderate). Severidad propagada desde react-router.
- vite (high). [Vite Vulnerable to Path Traversal in Optimized Deps `.map` Handling](https://github.com/advisories/GHSA-4w7w-66w2-5vf9). [launch-editor: NTLMv2 hash disclosure via UNC path handling on Windows](https://github.com/advisories/GHSA-v6wh-96g9-6wx3). [launch-editor: escapeCmdArgs() omits % escaping on Windows](https://github.com/advisories/GHSA-698v-4r3x-3vcv). [launch-editor: Editor CLI flag misinterpretation causing arbitrary command execution for some editors](https://github.com/advisories/GHSA-r825-w8mm-5pxw). [launch-editor: `fs.existsSync()` existence check can be bypassed on Windows](https://github.com/advisories/GHSA-587h-7wmj-h5pm). [Vite: Cross origin script execution through Vite custom middleware](https://github.com/advisories/GHSA-9jrq-w75r-8gcw). [Vite: Files outside `server.fs.allow` could be served when project paths match system paths on non-Windows machine](https://github.com/advisories/GHSA-rq7h-c2jc-7f22). [vite: `server.fs.deny` bypass on Windows alternate paths](https://github.com/advisories/GHSA-fx2h-pf6j-xcff).

## Alcance de las críticas

- MongoDB y Mongoose se ejecutan en la API. Mongoose hereda el aviso del driver y presentaba además avisos propios de sanitización. La corrección adopta Mongoose 9.13.4 con driver 7.9.1. El hook de guardado se adapta al contrato async del fabricante. [Aviso SRV](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c).
- proxy-addr se carga con Express. El código inspeccionado conserva trust proxy desactivado, por lo que el escenario de confianza por subred no está habilitado. El paquete se actualiza a 2.0.8. [Aviso](https://github.com/advisories/GHSA-jqcg-44mw-7w3h).
- tar pertenece al instalador de bcrypt 5 y procesa paquetes nativos durante instalación. La API no extrae archivos tar. bcrypt 6 retira esa cadena y preserva la verificación de hashes existentes comprobada en la regresión. [Aviso](https://github.com/advisories/GHSA-23hp-3jrh-7fpw).
- cross-spawn se encuentra en las herramientas ESLint/Jest. El escenario crítico requiere ejecución de comandos batch en Windows. El backend no importa esa biblioteca para atender peticiones. Ambos árboles pasan a 7.1.2. [Aviso](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).
- form-data proviene de Axios en frontend y corresponde al adaptador Node. El cliente Vite usa el adaptador de navegador. Se actualiza el paquete instalado a 4.0.7 para cerrar el aviso del inventario.

Los residuales moderados de Jest y los altos de React Router/Vite permanecen registrados. Resolver las rutas mayores del frontend exige una unidad con validación de navegación y revisión de APIs. El backend productivo tiene cero avisos en omit=dev. El gate global conserva NO-GO por el riesgo residual y los pendientes de IAM.

La decisión de compatibilidad y las pruebas específicas figuran en [ADR 003](ADR-003-dependencies.md) y [EVIDENCE.md](EVIDENCE.md).
