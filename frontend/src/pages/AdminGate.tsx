import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { AdminDashboardPage } from './AdminDashboardPage';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminRecuperarPage } from './AdminRecuperarPage';
import { useAdminSession, signOutAdmin } from '../features/admin/useAdminSession';


// Controla el acceso a /admin: muestra el login si no hay sesión, o el panel si la hay.
export function AdminGate() {
  const location = useLocation();
  const { session, loading, refresh } = useAdminSession();

  useEffect(() => { document.title = 'Café Cabra Escuela - Admin'; }, []);

  // La recuperación de contraseña es pública: no depende de la sesión.
  if (location.pathname === '/admin/recuperar') return <AdminRecuperarPage />;

  if (loading) {
    return <div className="min-h-screen grid place-items-center bg-[#f5f5f4] text-sm text-[#6b6b6b] font-sans">Cargando...</div>;
  }

  if (!session?.authenticated) {
    return <AdminLoginPage onLoggedIn={refresh} />;
  }

  return <AdminDashboardPage email={session.email} onLogout={async () => {
    await signOutAdmin();
    // Recarga la ruta del panel: vuelve a consultar la sesión desde cero y, si se cerró,
    // muestra el login. Evita quedar en el panel por un estado desactualizado en memoria.
    window.location.assign('/admin');
  }} />;
}