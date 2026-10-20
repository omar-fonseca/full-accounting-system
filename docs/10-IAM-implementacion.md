# IAM: implementación y puesta en marcha

## Contrato implementado

- Roles exactos: `Administrador` y `Colaborador`. El backend consulta el usuario actual en MongoDB en cada petición autenticada.
- `station_id` es la frontera de aislamiento actual (una estación por cuenta). No equivale todavía a una organización con múltiples estaciones. Ninguna petición de alta/edición acepta `station_id` del cliente.
- JWT HS256, secreto obligatorio de al menos 32 bytes, `sub`, `jti`, `sv`, `iss`, `aud`, `iat`, `exp`, duración 15 minutos. No se aceptan tokens anteriores firmados con el literal inseguro.
- Token solo en memoria del navegador, enviado como Bearer. No se usan cookies de sesión, localStorage ni sessionStorage. Recargar o cerrar la pestaña exige login; no se ha implementado refresh token. El token continúa siendo susceptible a XSS mientras esté en memoria: el hosting debe servir HTTPS y una CSP apropiada para el frontend.
- DTO: `{ id, nombre, email, role, station_id }`. Las credenciales se excluyen tanto del DTO como de la serialización del modelo.
- Logout revoca todas las sesiones de la cuenta incrementando `tokenVersion`; cambiar email o contraseña también revoca las sesiones previas. La modificación del propio email/contraseña requiere contraseña actual.
- Registro privado, administradores restringidos a su estación. El alta devuelve el nuevo usuario, nunca un token que reemplace la sesión del administrador.
- GET de usuario: administrador de la misma estación o el propio colaborador. PUT/DELETE: solo administrador de la misma estación. No se admite editar otra cuenta administradora ni borrar administradores por HTTP. La baja de colaboradores es lógica, preserva registros y revoca sesiones.
- Login devuelve el mismo 401 para usuario ausente, contraseña incorrecta, cuenta inactiva o identidad legacy sin asignar. Entrada estricta evita objetos como email y asignación masiva.
- Contraseñas nuevas: mínimo 12 caracteres y máximo 72 bytes UTF-8 para evitar truncamiento silencioso de bcrypt. Hashes bcrypt anteriores siguen siendo verificables; login también rechaza entradas de más de 72 bytes.
- Límite distribuido por ventana fija de 15 minutos en MongoDB: 30 intentos por IP y 10 por combinación IP/correo. TTL elimina contadores expirados. Ajustar estos valores a la concurrencia/NAT de la estación antes del rollout; el límite no es protección DDoS de perímetro.

## 1. Infraestructura y bootstrap

`backend/config/env.js` valida las variables antes de conectar. `backend/config/database.js` desactiva buffering de Mongoose. `backend/src/app.js` construye Express sin abrir puertos. `backend/src/index.js` conecta MongoDB, verifica el índice único de email, prepara la limitación compartida y solo después ejecuta listen.

SIGTERM/SIGINT cierran el listener, permiten finalizar peticiones, cierran conexiones inactivas y desconectan MongoDB; las conexiones pendientes se fuerzan tras 10 segundos. Una desconexión de MongoDB vuelve no disponible readiness y solicita apagado. El supervisor debe reiniciar el proceso. Los errores no muestran URI ni cuerpos de petición.

Salud: `/health/live` y `/health/ready`. El segundo responde 503 cuando la dependencia no está lista. `TRUST_PROXY` queda desactivado por defecto; configurar exclusivamente las IPs/CIDRs de los proxies reales y bloquear acceso directo si se usan encabezados reenviados.

## 2. Preparación sin asignaciones implícitas

No se han ejecutado estos comandos contra la base del proyecto. Son procedimientos explícitos para el operador autorizado. Probar primero sobre una copia restaurada con datos protegidos.

1. Usar Node 22 o superior y ejecutar `npm ci` en backend y frontend.
2. Copiar `backend/.env.example` a `backend/.env` y completar MongoDB, origen frontend y secreto aleatorio. El valor de ejemplo es rechazado deliberadamente. Generar un secreto con un gestor de secretos o `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`; no versionarlo ni compartirlo por chat.
3. Configurar las variables públicas de frontend usando su `.env.example`. Producción necesita `VITE_API_URL_PROD` con HTTPS; estas variables se incorporan al ejecutar `npm run build`.
4. En backend ejecutar `npm run iam:prepare`. Comprueba colisiones de correo por mayúsculas/espacios y crea, si hace falta, el índice único existente de email. No elimina índices, normaliza correos ni modifica cuentas. Resolver identidades ambiguas o correos inválidos explícitamente antes de activar IAM; la creación del índice debe planificarse según carga y tamaño de la colección.
5. Si existe una cuenta legacy, asignar rol y estación por ID mediante `iam:assign`. No se conceden roles por defecto. Asignar todas las cuentas autorizadas antes de cambiar tráfico; el hash de contraseña se conserva.
6. Si es una estación nueva sin administrador, usar `iam:bootstrap` con variables de entorno privadas. El script se ejecuta localmente con credenciales de administración de DB; no hay endpoint público de bootstrap.

### Asignar una cuenta legacy existente (PowerShell)

```powershell
$env:IAM_USER_ID = 'ID_MONGODB_DE_LA_CUENTA_REVISADA'
$env:IAM_STATION_ID = 'estacion-001'
$env:IAM_ROLE = 'Administrador' # O Colaborador, según revisión explícita
npm.cmd run iam:assign
```

El comando solo admite cuentas sin rol ni estación y rechaza reasignaciones. No es una API de escalamiento de privilegios ni un mecanismo para mover cuentas entre clientes. La operación incrementa versión de documento/sesión.

### Crear el primer administrador de una estación nueva (PowerShell)

```powershell
$env:IAM_STATION_ID = 'estacion-001'
$env:IAM_ADMIN_NAME = 'Nombre del administrador'
$env:IAM_ADMIN_EMAIL = 'administrador@dominio.example'
$iamSecurePassword = Read-Host 'Contraseña inicial (12 caracteres mínimo)' -AsSecureString
$iamCredential = [PSCredential]::new('bootstrap', $iamSecurePassword)
try {
  $env:IAM_ADMIN_PASSWORD = $iamCredential.GetNetworkCredential().Password
  npm.cmd run iam:bootstrap
} finally {
  Remove-Item Env:IAM_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  $iamCredential = $null
  $iamSecurePassword = $null
}
```

El script rechaza correos existentes y estaciones con un administrador activo. No usar estas variables de bootstrap en un despliegue recurrente. No se imprime la contraseña.

## 3. Rutas alineadas

API:

- `POST /auth/login`: público, `{ email, contraseña }` → `{ message, token, expiresIn, user }`.
- `POST /auth/register`: Administrador, `{ nombre, email, contraseña, role? }` → 201 `{ message, user }`.
- `GET /auth/me`: sesión válida → `{ user }`.
- `POST /auth/logout`: sesión válida → 204.
- `GET /auth/usuario/:id`: DTO directo bajo alcance de estación y permisos.
- `PUT /auth/usuario/:id`: `{ nombre?, email?, contraseña?, contraseñaActual? }` → `{ message, user }`.
- `DELETE /auth/usuario/:id`: baja lógica bajo permisos → `{ message }`.

Errores: `{ code, message }`; 400 entrada inválida, 401 sesión/credenciales, 403 permisos, 404 recurso ajeno/inexistente, 409 conflicto, 429 límite y 503 indisponibilidad. Estos errores sustituyen las cadenas inconsistentes anteriores; adaptar otros consumidores si existen.

React:

- `/` y `/login`: públicos; una sesión en memoria redirige según rol.
- `/register`: solo Administrador.
- `/admin-dashboard`: solo Administrador.
- `/collaborator-dashboard`: solo Colaborador.
- `/unauthorized`: mensaje sin datos privados y enlace al dashboard propio.
- `/admindashboard` se conserva como alias protegido.
- `/loginregister?mode=login` redirige a login; `?mode=register`, al registro privado.

ProtectedRoute valida rol y consulta `/auth/me` antes de renderizar una ruta privada. El backend sigue siendo la autoridad: ocultar un componente no sustituye RBAC. Una falla temporal de comprobación muestra reintento, sin renderizar el dashboard. Un 401 elimina la sesión correspondiente; respuestas atrasadas de otro token no afectan una sesión nueva.

## 4. Despliegue y regresión

1. Respaldar y comprobar restauración; inventariar clientes externos y cuentas sin identidad.
2. Preparar índices/asignaciones en staging; revisar permisos por cuenta y verificar la matriz de pruebas.
3. Desplegar backend y frontend compatibles en paralelo. Mantener una sola versión con capacidad de crear usuarios durante el corte: la versión antigua aún permite registro público y creación de cuentas sin estación.
4. Cambiar tráfico solo cuando readiness y pruebas sintéticas estén correctas. Bloquear acceso al backend inseguro; invalidar JWT anteriores y comunicar nuevo login. Esta transición no mantiene las sesiones vulnerables.
5. Ensayar reversión hacia una versión con los mismos controles. No volver al registro público ni eliminar campos/migraciones para revertir. Los cambios de esquema son aditivos y las bajas conservan documentos.

El código mantiene rutas y estructura, pero los cambios de seguridad son intencionales: registro privado, errores JSON uniformes, nuevo contrato de sesión, rechazo de cuentas sin asignar, baja lógica y reautenticación. No se presenta una garantía absoluta de cero regresiones ni de disponibilidad productiva sin ensayo del entorno real.

## Verificación reproducible

```powershell
# Desde backend
npm.cmd test
# Desde frontend
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Las pruebas backend arrancan un MongoDB temporal propio mediante mongodb-memory-server: nunca usan MONGODB_URI del proyecto. Requieren descarga del binario oficial en la primera ejecución. Si ya se dispone de un mongod compatible, configurar `MONGOMS_SYSTEM_BINARY` con su ruta absoluta. No configurar esa variable con scripts ni ejecutables desconocidos.

Las pruebas cubren autorización real HTTP/MongoDB, alcance por estación, hashes legacy, DTO, falsificación/expiración, revocación, concurrencia de registro, cuentas sin asignación, limitación de intentos y orden de bootstrap. Las pruebas frontend cubren navegación pública/privada, ambos roles, login, alta, expiración, almacenamiento en memoria, bearer y respuestas 401 tardías.

Pendiente de validación operativa: certificados/HTTPS, CSP del hosting frontend, configuración del proxy, restauraciones, secretos/rotación y carga concurrente real. MFA, recuperación de contraseña y sesiones persistentes no forman parte de esta implementación; añadirlas exige sus propios flujos y pruebas.
