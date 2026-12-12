# ADR 004 · Actualización de React Router y Vite

[DECIDIDO] Los avisos altos de React Router 6 y Vite 5 se resuelven actualizando a react-router-dom 7.18.7 y Vite 8.4.2, con @vitejs/plugin-react 6.3.1. React y React DOM conservan su versión 18. El router sigue utilizando BrowserRouter, Routes, Navigate y los hooks existentes en modo declarativo. Los mínimos del toolchain son Node 20.19 o Node 22.12 en adelante. El workflow utiliza Node 22. [Migración de Router](https://reactrouter.com/7.18.7/upgrading/v6), [migración de Vite](https://vite.dev/guide/migration).

Vite 8 compila mediante Rolldown/Oxc. La configuración existente solo declara el plugin React y el servidor. Se retira @vitejs/plugin-react-swc, que carece de consumidores y mantiene un peer de Vite antiguo. Vite pasa de dependencies a devDependencies para expresar su responsabilidad en desarrollo y build. Quien ejecute preview necesita instalar las herramientas de desarrollo. El despliegue de archivos estáticos consume la salida de build.

La validación de navegación y login ejecuta AuthProvider, LoginRegisterPage y ProtectedRoute reales con MemoryRouter y React Test Renderer. Un adaptador Axios sintético conserva los datos dentro del proceso. Las rutas de prueba reproducen los puntos de entrada actuales. La comprobación visual fue bloqueada por el rechazo del permiso de acceso del navegador a localhost.

[DECIDIDO] PostgreSQL 16 con Drizzle continúa como destino del gate R4. La recuperación previa conservó y verificó MongoDB como persistencia actual para evitar regresiones. Esta actualización del frontend no implementa una transición de datos. La migración a PostgreSQL requiere mapeo de datos, reconciliación y ensayo de recuperación según el plan maestro.
