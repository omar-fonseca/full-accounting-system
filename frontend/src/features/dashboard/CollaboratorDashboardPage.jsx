import SessionControls from '../auth/SessionControls';
export default function CollaboratorDashboardPage() {
  return <main><h1>Dashboard de colaborador</h1><SessionControls />
    <p>Tu sesión está activa. Las funciones operativas se habilitarán según los permisos de tu estación.</p>
  </main>;
}
