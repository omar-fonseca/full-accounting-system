# Auditoría CTO · Full Accounting System

**Fecha:** 1 de octubre de 2026. **Base:** checkout local, commit `2e2e87f`. **Alcance:** código y documentación versionados; contraste comercial con fuentes públicas primarias. No se cambió código operativo ni se consultaron datos de producción.

## Dictamen ejecutivo

El proyecto es un **prototipo técnico con autenticación parcial y una interfaz de demostración**, anterior a un MVP operativo de estación de servicio. Hay una base reutilizable, pero no evidencia suficiente para certificar estabilidad, seguridad o disponibilidad productiva. La mejor inversión inmediata es asegurar usuarios y construir una primera función comercial verificable: conciliación de turnos, caja y combustible, conectada al POS que el cliente ya utiliza.

La evolución propuesta mantiene React, Express, Mongoose y MongoDB. Utiliza una fachada Strangler Fig, una capa anticorrupción (ACL) y un monolito modular. No requiere reescritura ni migración inicial de base de datos.

**Cero interrupciones es un requisito de diseño y aceptación, no una garantía demostrable leyendo este repositorio.** Faltan topología productiva, tráfico, configuración de Atlas, respaldos, consumidores y procedimientos de despliegue. Corregir vulnerabilidades también cambia comportamientos inseguros: no se deben conservar accesos anónimos ni tokens firmados con una clave pública para aparentar compatibilidad.

## 1. Diagnóstico técnico: AS-IS

### Capacidad efectivamente construida

- Frontend React 18 con Vite, React Router, Axios, Material UI, Ionic y Recharts; organización por `features` para home, auth y dashboard.
- Backend Express 4 con rutas, dos controladores y un modelo Mongoose: `Usuario`. Ocho archivos JavaScript entre `backend/src` y `backend/config`.
- Registro con bcrypt, login con comparación de contraseña y emisión de JWT; consulta, edición y eliminación de usuarios.
- Dashboard con datos literales. No hay implementación de ventas, turnos, caja, tanques, inventario, flotas, facturación ni asientos contables.

**Madurez por dimensión:** estructura inicial aprovechable; identidad incompleta; dominio operativo pendiente; seguridad insuficiente; calidad automatizada sin demostrar; explotación productiva no verificada. Un número global de madurez ocultaría estas diferencias.

### Fortalezas que deben conservarse

1. Separación frontend/backend y cliente HTTP centralizado: puntos claros para evolucionar sin alterar toda la UI.
2. Componentes React agrupados por funcionalidad y rutas backend separadas de los controladores.
3. Hash de contraseña con bcrypt, coste 10, tanto en registro como en actualización. Es una base correcta; su coste debe medirse en el entorno real.
4. Validaciones requeridas en Mongoose e intención de unicidad de email; confirmar que el índice existe en la base desplegada.
5. Lockfiles versionados, ejemplos de variables de entorno, exclusión de `.env` y configuración ESLint frontend.
6. Documentación de aprendizaje y arquitectura. Es útil como intención, pero no prueba de implementación.

### Hallazgos priorizados y evidencia

**F1 · Crítico si la API es accesible: usuarios sin control de acceso.** `backend/src/routes/authUsuarios.js:11` registra GET, PUT y DELETE sin middleware de autenticación ni autorización. Los controladores tampoco verifican propietario o rol. Con un identificador válido se puede consultar, modificar o eliminar una cuenta. Prioridad: verificar identidad y permisos en el servidor y restringir el acceso directo al legacy. CORS no sustituye esta protección.

**F2 · Alto: clave de firma JWT literal.** `backend/src/controllers/authController.js:7` usa `"process.env.JWT_SECRET"`, no el valor de la variable. Cualquier verificador que confíe en esa clave aceptaría tokens falsificables. En este checkout ni siquiera se verifica el JWT; F1 ya permite acceso sin token. Solución: emisor y verificador nuevos con secreto real, validación de configuración y algoritmo, expiración, audiencia y emisor explícitos. Los tokens antiguos no permiten distinguir usuarios legítimos de falsificaciones.

**F3 · Alto: exposición del hash.** `backend/src/controllers/usuarioController.js:7` obtiene el documento completo y en la línea 11 lo devuelve. `backend/src/models/usuario.js:6` no excluye `contraseña`. La respuesta puede revelar el hash y facilitar ataques fuera de línea. Devolver DTO con lista permitida de campos; en el adaptador nuevo excluir el hash salvo para verificar credenciales.

**F4 · Alto antes de un piloto: sesión incompleta.** `frontend/src/features/auth/LoginRegisterPage.jsx:39` imprime el token y navega al panel; no establece una sesión utilizable por peticiones posteriores. `frontend/src/services/apiClient.js:3` no incorpora autenticación y `frontend/src/App.jsx:12` deja el panel abierto. El panel actual contiene datos de muestra, así que abrirlo no demuestra filtración de ventas reales. Agregar ciclo de sesión, cierre de sesión, manejo de expiración y permisos del backend. Retirar tokens de logs.

**F5 · Alto para continuidad: servidor disponible antes que su dependencia.** `backend/src/app.js:12` inicia conexión a MongoDB y la línea 33 abre el puerto sin esperar disponibilidad; el error solo se registra. Puede aceptar tráfico aunque la base no esté lista. Faltan readiness, liveness, drenaje de peticiones y tratamiento de pérdida de conexión. Deben agregarse al nuevo proceso/fachada antes de redirigir tráfico.

**F6 · Medio: validación, abuso y concurrencia.** Se valida presencia, no tipos, longitudes, formato o límites; el email recibido se utiliza directamente en consultas. Login distingue usuario inexistente de contraseña incorrecta y no hay limitador de intentos visible. `findOne` seguido de `save` no evita carreras de registro: el índice único debe ser la autoridad y el error de duplicado debe traducirse. Identificadores inválidos y duplicados pueden acabar como 500. La edición por lectura-modificación-escritura carece de una política explícita de conflictos. Agregar validación de escalares, límites, errores contractuales y control de concurrencia donde corresponda.

**F7 · Medio: mantenibilidad y dependencias.** Controladores mezclan HTTP, persistencia, criptografía y reglas; `backend/config/*.js` contiene solo comentarios. `body-parser` se importa directamente pero no está declarado como dependencia directa: el lockfile lo incluye transitivamente, así que no afirmo que el arranque falle hoy. Usar `express.json()` en el proceso nuevo o declarar la dependencia cuando se toque ese código. No se hizo auditoría de vulnerabilidades de paquetes; sus versiones declaradas no bastan para afirmar CVEs explotables.

**F8 · Alto para la capacidad de cambiar: verificación insuficiente.** El script de pruebas backend falla deliberadamente con “no test specified”; no se encontraron suites ni CI versionadas. El README marca arquitectura completada, aunque no existen servicios, repositorios ni middleware global implementados. `docs/06-current-architecture.md` describe algunas rutas antiguas. Corregir la documentación con evidencia y añadir pruebas antes de sustituir comportamientos.

### Puntos únicos de fallo y límites de esta auditoría

Todas las operaciones persistentes visibles dependen de MongoDB; no se observa modo degradado ni cola local. Un único proceso Express sería un punto único de fallo si así se despliega, pero no se conoce el número real de réplicas. Atlas puede tener redundancia: no se inspeccionó su configuración. Tampoco hay evidencia versionada de balanceador, restauraciones ensayadas, monitoreo o recuperación ante desastre.

**Validación realizada:** lectura de todo el backend, flujos frontend relevantes, manifiestos, lockfile y documentación; comprobación de sintaxis de los ocho archivos JS backend con `node --check` por entrada estándar. No había `node_modules` en este checkout: no se ejecutaron build, lint ni integración HTTP/MongoDB. No se accedió a producción, se intentaron ataques ni se midieron rendimiento o disponibilidad.

## 2. Arquitectura y DDD: TO-BE

### Diseño general

Un monolito modular permite transacciones locales, despliegues simples y límites claros. La fachada puede ser un proceso aparte para convivir con el legacy sin editar sus controladores. Los módulos nuevos se alojan juntos inicialmente. Separar microservicios solo cuando carga, equipos o disponibilidad lo justifiquen.

Dependencias: `HTTP → casos de uso → dominio`; los adaptadores implementan puertos definidos hacia el interior. Las entidades no importan Express, Mongoose, Axios, JWT ni variables de entorno. Un punto de composición inyecta repositorios, reloj, identidad, generador de IDs y publicación de eventos.

Estructura propuesta, aditiva: `backend-next/src/modules/{contexto}/{domain,application,infrastructure,interfaces}` y `backend-next/src/legacy-acl`. Es un destino nuevo, no un movimiento masivo de archivos existentes.

### Bounded contexts, agregados y casos de uso

1. **Identidad y organizaciones — soporte.** Agregados `Usuario` y `Organizacion`; membresías y permisos por estación con límites propios si crecen. Casos: autenticar, invitar, asignar acceso, revocar sesión. Un registro público no concede rol de administrador. `tenantId` y estación autorizada se resuelven desde identidad verificada; nunca se confía en el cliente para ese alcance.
2. **Turnos y caja — núcleo inicial.** Raíz `Turno`, con responsable, estado, fondo inicial, movimientos y referencia al arqueo; movimientos pueden almacenarse separadamente preservando sus reglas mediante el repositorio. Casos: abrir turno, registrar ingreso/retiro, preparar arqueo, aprobar diferencia, cerrar. Invariantes: un turno activo por caja definida, cierre único y ningún movimiento nuevo tras cierre. Usar restricciones e interpretación atómica de estado/versión, no solo validaciones en memoria.
3. **Combustible y conciliación — núcleo diferenciador.** Agregados `Tanque`, `RecepcionCombustible` y `Conciliacion`; lecturas y movimientos con identidad propia, sin cargar el historial entero dentro de Tanque. Casos: registrar recepción, capturar lectura, conciliar período, justificar ajuste. Invariantes: unidad y base de medición consistentes, procedencia y momento de cada lectura, movimientos no duplicados y ajustes autorizados. Capacidad excedida o saldo extraño genera revisión; no se descarta un hecho físico importado para forzar un saldo ideal.
4. **Ventas y cobros — núcleo futuro.** Raíz `Venta` con líneas y totales; `Pago` como agregado con ciclo de vida independiente cuando hay proveedor externo. Casos: importar/registrar venta, confirmar cobro, anular con motivo y compensación. Invariantes: identificador externo único por origen/cliente, precio y moneda conservados, transiciones válidas y ningún cobro duplicado. Surtidor/manguera son referencias; el control físico del surtidor pertenece a una integración separada.
5. **Inventario de tienda — soporte.** Agregados `Producto`, `ExistenciaPorUbicacion` y `MovimientoInventario`. Casos: entrada, salida, traslado, ajuste y consulta de kardex. Serializar o versionar cambios de saldo; no mezclar litros de combustible con unidades de tienda.
6. **Flotas y crédito — expansión comercial.** Agregados `CuentaFlota` y `AutorizacionConsumo`, con referencias a vehículo y conductor. Casos: fijar cupo, reservar saldo, autorizar carga, confirmar consumo y liberar reserva. Invariante: disponible = límite − consumo pendiente de pago − reservas vigentes; comprobación y reserva atómicas para evitar sobregiros concurrentes.
7. **Contabilidad — expansión.** Raíces `Asiento` y `PeriodoContable`; entidades cuenta y líneas. Casos: contabilizar venta/cierre, reversar, cerrar período. Débitos = créditos por moneda y reglas de conversión; asiento publicado inmutable, corrección mediante reverso y prohibición de registrar en período cerrado. La política contable se valida con el profesional del cliente.
8. **Facturación e integraciones fiscales — frontera externa.** Raíz `DocumentoFiscal`; casos emitir, consultar estado y corregir según proveedor y jurisdicción. ACL por proveedor. Un fallo externo queda pendiente con reintento y reconciliación; no inventar estados de aceptación. Su implementación depende de país, reglas y proveedor que todavía no se han definido.

Reportes será inicialmente una proyección de lectura de estos contextos, no la autoridad sobre ventas o saldos. Conectores POS/telemetría transforman formatos externos mediante ACL; no imponen sus estructuras al dominio.

### Reglas que sostienen el diseño

- Objetos de valor: `Dinero` con moneda y precisión definida; `Volumen` con unidad, escala y base de medición; `RangoTemporal`, IDs y `Email`. Usar enteros escalados o decimales exactos, no aritmética binaria de `Number` para totales financieros.
- Cada agregado protege una frontera de consistencia. Referencias por ID entre contextos; no repositorios compartidos ni escrituras cruzadas a colecciones ajenas.
- `VentaConfirmada`, `TurnoCerrado` y `RecepcionRegistrada` alimentan conciliación y contabilidad. Outbox transaccional donde se confirma el cambio y consumidor idempotente por ID de evento. Entrega al menos una vez; no prometer exactamente una vez entre sistemas externos.
- Registrar fecha del hecho, fecha de recepción, zona horaria de la estación, fuente y versión. Detectar lecturas fuera de orden, reinicio de totalizadores, cambios de precio, devoluciones y muestras faltantes.
- Ejemplo de conciliación: existencia esperada = inicial + recepciones − despachos ± ajustes aprobados; diferencia = medida final − esperada. Comparar mediciones de igual base y ventana temporal. Una diferencia es una alerta explicable, no prueba automática de fraude o fuga.

## 3. Integración segura sin reescritura

### Secuencia y puertas de avance

**A. Inventariar y fijar contratos.** Identificar despliegue, usuarios, clientes API, DNS, backups y flujos realmente usados. Registrar métodos, rutas, códigos y formas de respuesta. Crear pruebas de caracterización de registro, login y CRUD autorizado con datos sintéticos; capturar expresamente los comportamientos inseguros que se corregirán. Confirmar restauración en un entorno aislado.

**B. Desplegar fachada y entorno paralelo sin tráfico operativo.** Mantener el proceso y código legacy. La fachada traduce contratos, limita abuso, filtra DTO y enruta a legacy o módulos nuevos. Preparar dos instancias sanas, balanceo, HTTPS, readiness de dependencias, drenaje y métricas. Restringir el acceso de red al legacy para que no se pueda saltar la fachada. Validar conectividad interna antes del cambio de acceso externo.

**C. Sustituir identidad de manera controlada.** Nuevo emisor/verificador, repositorio adaptador sobre la colección de usuarios existente y hashes bcrypt conservados. Un único propietario de cada escritura. Publicar frontend compatible y soporte para reautenticación antes de exigir sesión. Cortar aceptación de JWT firmados con el literal; no hacer canje basado solo en esos tokens. La reautenticación es una transición necesaria, aunque el servicio siga disponible. Si no puede interrumpirse ni una sesión, primero se necesita una identidad alternativa confiable; ambas exigencias no se cumplen aceptando la clave comprometida.

**D. Primera función en paralelo y solo lectura.** Importar copias o exportaciones del POS con permisos mínimos a colecciones nuevas; ninguna escritura sobre el POS o surtidores. Crear conciliación propuesta, marcar cobertura y datos faltantes, comparar con el cierre humano. Registrar origen, hash del archivo e ID de fila para trazabilidad y deduplicación. La caída de esta función no bloquea el despacho ni la caja actual.

**E. Ejecutar en sombra y habilitar por estación.** Duplicar únicamente cálculos o lecturas hacia el módulo nuevo; nunca replicar órdenes de cobro, borrado o publicación fiscal. Comparar resultados con casos conocidos y operadores. Habilitar primero una estación y luego cohortes con bandera por organización/estación. La bandera no permite desactivar controles de acceso.

**F. Escrituras nuevas con consistencia demostrada.** Migraciones expand-contract: agregar campos opcionales/colecciones, crear índices tras analizar duplicados y carga, completar datos por lotes reanudables, verificar conteos e invariantes. Evitar cambiar nombres o borrar campos mientras existan clientes antiguos. No normalizar emails masivamente sin resolver colisiones. Mantener un escritor por agregado; usar outbox para propagación. No introducir dual-write legacy/nuevo sin recuperación explícita.

**G. Reversión ensayada y retiro selectivo.** Si falla el nuevo conciliador, desactivar su ruta y volver a lectura/exportación previa. Si ya hubo escrituras, conservarlas y reconciliarlas antes de ceder su propiedad; cambiar una bandera no revierte datos. No restaurar un backup sobre producción como rollback rutinario. Retirar rutas antiguas solo cuando no tengan consumidores, se haya cumplido la retención acordada y exista evidencia de operación estable. La reversión nunca reabre F1–F3.

### Criterios de aceptación propuestos

Antes de cada avance: contratos autorizados pasan; ninguna respuesta contiene hashes/tokens en logs; acceso entre organizaciones y estaciones ajenas es rechazado; cero duplicados al reintentar y cero diferencias inexplicadas en el conjunto de aceptación. Ensayar caída de MongoDB, muerte de proceso durante petición, eventos duplicados/fuera de orden, reintento tras timeout y cierre concurrente.

En el piloto, comparar p95, errores, retraso de importación y conciliaciones pendientes con una línea base acordada. Como umbral inicial negociable, detener avance si p95 aumenta más del 10% o errores más de 0,5 puntos porcentuales durante 15 minutos; cualquier pérdida, cobro duplicado o acceso indebido detiene el avance de inmediato. Tráfico bajo requiere casos de prueba suficientes además de porcentajes. Son criterios propuestos, no resultados medidos.

Acordar SLO, RPO y RTO con el operador después de medir la operación. Los procesos físicos siguen con su sistema actual. Un futuro modo offline exige almacenamiento durable local, identidad, orden y reglas de resolución de conflictos; una PWA por sí sola no asegura continuidad.

## 4. Mercado y producto

### Evidencia competitiva

[Petrosoft CStoreOffice](https://petrosoftinc.com/c-store-office/) ofrece back-office para estaciones y tiendas con inventario, conciliación y conexión contable. Su [reporte SIR](https://help.petrosoftinc.com/Content/Reports/Fuel_Reports/SIR_for_all_products.htm) compara ventas, entregas y lecturas, y contempla integración con medición automática de tanques. [Gilbarco Veeder-Root](https://www.gilbarco.com/eu/our-solutions/wetstock-management) ofrece gestión del combustible desde entrega hasta despacho. [GoFleet](https://www.gofleet.com/solutions/fuel-maintenance/) ofrece captura de consumo y datos del vehículo desde ECM.

Estas fuentes confirman competencia funcional, no demanda local validada, cuota de mercado, precios comparables ni disposición a pagar. Tener dashboard, inventario o gráficas no constituye por sí solo un diferencial defendible.

### Nichos priorizados — hipótesis comerciales

**1. SaaS de cierre y conciliación para operadores independientes o pequeñas redes.** Comprador: propietario o administrador que consolida POS, caja y lecturas en hojas de cálculo. Dolor: horas de cierre y diferencias que se detectan tarde. Producto inicial: importar datos, conciliar por turno, explicar diferencias y generar evidencia exportable. Cobro: alta por integración y suscripción mensual por estación, con niveles por conectores y soporte. Es la prioridad porque puede coexistir con los sistemas operativos; todavía requiere construir el dominio.

**2. Control de convenios de consumo para flotas atendidas por una estación o red.** Comprador: administrador de flota y cartera de la estación. Producto: cupos, vehículo/conductor, autorizaciones y conciliación de consumos. Cobro: suscripción por cuenta y tramo de vehículos activos. Requiere identidad, ventas, reservas atómicas y conciliación; empezar con límites operativos, sin asumir financiación propia ni riesgo crediticio.

**3. Analítica de combustible con conectores de telemetría.** Comprador: operador con medidores disponibles. Producto: ingestión de lecturas, alertas justificadas y conciliación. Cobro por estación/tanque conectado más instalación. Depende de acceso a protocolos, licencias y calidad del hardware; validar esos costos antes de comprometer margen. No venderlo como sustituto certificado de detección de fugas.

**4. POS y facturación integrada.** Puede cobrar por sede/caja y consumo del proveedor, pero exige continuidad en el punto de venta, periféricos, pagos y requisitos locales. Se recomienda una alianza e integración después del piloto de conciliación. No hay país confirmado ni implementación fiscal; no se atribuye cumplimiento DIAN u otra autoridad al sistema actual.

### Diferencial a construir

**Conciliación auditable que se conecta al POS existente y explica cada diferencia hasta el dato de origen.** Su defensa técnica combina conectores fiables, deduplicación, historial de ajustes aprobados, permisos por estación, trabajo con conectividad intermitente y tiempos de incorporación cortos. La ventaja comercial debe comprobarse mediante menos tiempo de cierre y resolución más rápida de diferencias. No prometer ahorro por fraude detectado sin validación humana.

Plan de descubrimiento: 8–12 entrevistas con operadores del segmento, observar cierres y obtener exportaciones anonimizadas con autorización; buscar dos aliados para piloto pagado y una oferta mensual concreta. País, tamaño de estación, POS, hardware, volumen y presupuesto quedan por confirmar. No se estima TAM ni precio de mercado con información insuficiente.

Unidad económica: ingreso mensual por estación menos infraestructura, conectores/licencias y soporte recurrente. Cobrar incorporación cuando haya trabajo por cliente; medir horas de soporte, costo de integración y tiempo hasta primera conciliación. El precio se valida contra beneficio comprobado y aceptación de una propuesta, no con respuestas hipotéticas a una encuesta.

## 5. Próximos tres pasos accionables

### Paso 1 · Asegurar y medir la base — días 1–5 orientativos

**Código:** rama aditiva, pruebas de caracterización, fachada con autenticación/autorización, DTO seguro, nuevo firmante JWT, readiness y registro sin secretos. Mantener legacy en red restringida y preparar frontend de sesión. Corregir afirmaciones de documentación. Ejecutar primero en staging; no exponer datos reales antes de resolver F1–F3.

**Negocio:** confirmar país, operación existente, responsable del piloto, sistemas conectados y permisos de datos; iniciar entrevistas y medir tiempo/dificultad del cierre actual.

**Responsables:** líder técnico y responsable de producto con administrador de estación. **Terminado cuando:** acceso anónimo y entre cuentas denegado, hash ausente en DTO, nueva sesión comprobada, restauración aislada y transición ensayadas. Dependencias de producción pueden extender el plazo.

### Paso 2 · Entregar una conciliación de extremo a extremo — semanas 2–3 orientativas

**Código:** módulos de turnos/conciliación con objetos Dinero y Volumen, adaptador CSV/POS de solo lectura, importación idempotente, procedencia y reporte por turno. Pruebas de duplicación, redondeo, datos faltantes y cierre concurrente. Sin controlar surtidores ni sustituir cobros.

**Negocio:** validar el informe con dos operadores, acordar indicadores de éxito y presentar oferta de piloto con incorporación y mensualidad separadas.

**Responsables:** backend, frontend y operador referente. **Terminado cuando:** una estación completa cierres de muestra con todas las diferencias explicadas o asignadas a revisión, importaciones repetidas no duplican datos y el comprador acepta el alcance/precio del piloto.

### Paso 3 · Piloto controlado y decisión comercial — semanas 4–6 orientativas

**Código:** habilitación por estación, observabilidad, control de organizaciones, alarmas y reversión ensayada; conservar operación original. Comparar durante al menos dos semanas de cierres representativos y documentar incidencias.

**Negocio:** medir tiempo de cierre antes/después, adopción, discrepancias resueltas, horas de soporte y margen de contribución. Meta comercial inicial propuesta: dos pilotos pagados; objetivo de utilidad acordado, por ejemplo 30% menos tiempo de conciliación, nunca presentado como resultado obtenido.

**Responsables:** líder técnico, producto y cliente piloto. **Terminado cuando:** el cliente decide continuar pagando, la mejora acordada es comprobable y no hubo pérdida ni duplicación de datos atribuible a la integración. Si no hay aceptación o el soporte hace inviable el margen, reducir el alcance antes de desarrollar flotas, POS o telemetría.

Los plazos son de planificación, condicionados a equipo, acceso a muestras y entorno. La siguiente decisión concreta es aprobar un piloto de conciliación aditiva y una base segura, manteniendo la operación vigente como autoridad durante la validación.
