# KORE Station

Plataforma B2B privada para propietarios, administradores, contadores y operadores de estaciones de servicio en Colombia. Su objetivo es organizar ventas, turnos, pagos y conciliaciones por organización y estación. Las decisiones regulatorias y contables corresponden a los responsables autorizados.

## Estado de la recuperación

Esta rama recupera la implementación conservada en `591946d`. El inventario, la evidencia de pruebas y los impedimentos para el piloto están en [EVIDENCE.md](docs/recovery/EVIDENCE.md). Para continuar el trabajo, consulta [AGENTS.md](AGENTS.md) y el [estado de ejecución](docs/recovery/EXECUTION_STATE.md).

| Área | Implementación en esta base | Evolución acordada |
| --- | --- | --- |
| Acceso | API Express con JWT, bcrypt, usuarios, membresías, organizaciones y estaciones en Mongoose. Login y gestión autenticada de miembros. | Identidad individual, activación privada, licencias, MFA y StationScope conforme a los contratos de R1 y R3. |
| Operaciones | API de ventas y validación monetaria. El dashboard contiene vistas y servicios con datos de muestra. Ventas usa la API salvo configuración explícita de mock. | Turnos, pagos, cierres transaccionales y una venta canónica en Operations. |
| Interfaz | React, JavaScript, React Router y Vite. Landing, login y dashboard. | Tema único accesible y persistente, TypeScript y vistas por responsabilidad. |
| Datos y operación | MongoDB y Mongoose. El trabajo local requiere acceso a la base configurada. | PostgreSQL 16 y Drizzle con migración reconciliada. Operación híbrida con una sola autoridad por venta. |

## Desarrollo local

1. Utiliza Node.js 22 para reproducir la versión mayor del workflow. Instala con `npm ci` en `backend` y después en `frontend`. Cada paquete mantiene su lockfile.
2. En una instalación nueva, crea `backend/.env` y `frontend/.env` a partir de sus respectivos `.env.example`. Conserva los archivos locales existentes. Usa MongoDB de desarrollo, una clave JWT exclusiva del entorno y el origen permitido en `FRONTEND_URL`. Configura `VITE_API_URL_DEV` con la dirección del backend local. Las variables `VITE_*` se incluyen en el cliente.
3. Desde `backend`, ejecuta `npm start`. El puerto predeterminado es 5000. En desarrollo el proceso puede elegir el siguiente puerto libre. Comprueba la dirección que anuncia al iniciar.
4. Desde `frontend`, ejecuta `npm run dev` y abre la dirección indicada por Vite, normalmente con puerto 5173. El aprovisionamiento de una estación de desarrollo se realiza con el script privado `backend/scripts/bootstrap-tenant.js`. Revisa sus parámetros y la base de destino antes de ejecutarlo.

## Pruebas y entrega

| Carpeta | Comandos del workflow | Alcance |
| --- | --- | --- |
| `backend` | `npm run lint`, `npm test` | ESLint, Jest y Supertest. Las pruebas con dobles de persistencia cubren lógica del servicio. |
| `frontend` | `npm run lint`, `npm run build` | ESLint y compilación de producción con Vite. La navegación real requiere validación adicional. |

GitHub Actions instala con lockfiles y ejecuta estos controles en PR y en pushes a main. Separa los datos de desarrollo y pruebas de los de producción. El piloto depende de la resolución de los hallazgos de autorización, reintentos y dependencias, además de los controles de los gates posteriores.

## Arquitectura y hoja de ruta

El backend actual organiza rutas, controladores, servicios y modelos en JavaScript. La dirección aprobada es un monolito modular con seis contextos, contratos públicos, dominio independiente y adaptadores de infraestructura. Compliance pertenece a RegOps. La secuencia, las condiciones de avance y las fuentes pendientes están en el [plan maestro](docs/recovery/RECOVERY_PLAN.md) y el [índice de conocimiento](docs/recovery/INDEX.md).

La creación HTTP de ventas requiere Idempotency-Key con UUID v4 y reutilización de esa clave al reintentar la misma operación. El cliente usa VITE_API_URL_DEV durante desarrollo y VITE_API_URL_PROD en producción, donde exige HTTPS. Para la prueba de respuesta perdida con MongoDB configura SALES_TEST_MONGO_URI en backend. El contrato y sus límites están en [ADR 002](docs/recovery/ADR-002-sale-retry.md).
