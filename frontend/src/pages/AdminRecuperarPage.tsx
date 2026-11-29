import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FaArrowLeftLong } from 'react-icons/fa6';
import { solicitarRecuperacion, restablecerClave } from '../features/admin/useAdminSession';

// Pantalla de recuperación de contraseña. Si la URL trae ?token (enlace del correo), muestra el
// formulario para fijar la nueva clave; si no, el formulario para pedir el correo de recuperación.
export function AdminRecuperarPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  return token ? <FormularioNuevaClave token={token} /> : <FormularioSolicitud />;
}

const cardClass = 'mx-auto w-full max-w-md space-y-4 rounded-lg border border-[#e5e5e5] bg-white px-6 pb-6 pt-8';
const inputClass = 'mt-1 w-full rounded-lg border border-[#d4d4d4] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none';
const botonClass = 'block w-full rounded-lg border border-[#111111] bg-[#111111] px-12 py-3 text-sm font-medium text-white transition-colors hover:bg-transparent hover:text-[#111111] disabled:opacity-60';

function Marco({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen grid place-items-center bg-[#f5f5f4] font-sans p-6">{children}</div>;
}

function LogoCabecera({ titulo, bajada }: { titulo: string; bajada: string }) {
  return (
    <div className="text-center">
      <img src="/images/cafe-cabra-escuela-negro.png" alt="Café Cabra Escuela" className="admin-login-logo" />
      <h1 className="text-xl font-bold text-[#111111]">{titulo}</h1>
      <p className="mt-1 text-sm text-[#6b6b6b]">{bajada}</p>
    </div>
  );
}

function FormularioSolicitud() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setEnviando(true);
    const mensaje = await solicitarRecuperacion(email.trim().toLowerCase());
    setEnviando(false);
    if (mensaje) { setError(mensaje); return; }
    setListo(true);
  }

  if (listo) {
    return (
      <Marco>
        <div className={cardClass}>
          <LogoCabecera titulo="Revisa tu correo" bajada="Si el correo corresponde a una cuenta de administrador, te enviamos un enlace para restablecer tu contraseña. El enlace vence en 1 hora." />
          <Link to="/admin" className="flex items-center justify-center gap-1 text-xs text-[#6b6b6b] hover:underline">
            <FaArrowLeftLong aria-hidden="true" /> Volver al inicio de sesión
          </Link>
        </div>
      </Marco>
    );
  }

  return (
    <Marco>
      <form onSubmit={onSubmit} className={cardClass}>
        <LogoCabecera titulo="Recuperar contraseña" bajada="Ingresa el correo de tu cuenta y te enviaremos un enlace para crear una nueva contraseña." />
        <div>
          <label className="block text-sm font-medium text-[#111111]" htmlFor="rec-email">Correo</label>
          <input className={inputClass} id="rec-email" type="email" required autoComplete="username"
            value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@correo.cl" />
        </div>
        {error && <p className="text-sm text-[#b3261e]" role="alert">{error}</p>}
        <button className={botonClass} type="submit" disabled={enviando}>
          {enviando ? 'Enviando...' : 'Enviar enlace'}
        </button>
        <Link to="/admin" className="flex items-center justify-center gap-1 text-xs text-[#6b6b6b] hover:underline">
          <FaArrowLeftLong aria-hidden="true" /> Volver al inicio de sesión
        </Link>
      </form>
    </Marco>
  );
}

function FormularioNuevaClave({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirma, setConfirma] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    if (password !== confirma) { setError('Las contraseñas no coinciden.'); return; }
    setEnviando(true);
    const mensaje = await restablecerClave(token, password);
    setEnviando(false);
    if (mensaje) { setError(mensaje); return; }
    setListo(true);
  }

  if (listo) {
    return (
      <Marco>
        <div className={cardClass}>
          <LogoCabecera titulo="Contraseña actualizada" bajada="Ya puedes ingresar al panel con tu nueva contraseña." />
          <Link to="/admin" className={botonClass + ' text-center no-underline'}>Ir al inicio de sesión</Link>
        </div>
      </Marco>
    );
  }

  return (
    <Marco>
      <form onSubmit={onSubmit} className={cardClass}>
        <LogoCabecera titulo="Nueva contraseña" bajada="Crea una contraseña de al menos 8 caracteres." />
        <div>
          <label className="block text-sm font-medium text-[#111111]" htmlFor="rec-pass">Nueva contraseña</label>
          <input className={inputClass} id="rec-pass" type="password" required autoComplete="new-password"
            value={password} onChange={e => setPassword(e.target.value)} placeholder="********" />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#111111]" htmlFor="rec-pass2">Repetir contraseña</label>
          <input className={inputClass} id="rec-pass2" type="password" required autoComplete="new-password"
            value={confirma} onChange={e => setConfirma(e.target.value)} placeholder="********" />
        </div>
        {error && <p className="text-sm text-[#b3261e]" role="alert">{error}</p>}
        <button className={botonClass} type="submit" disabled={enviando}>
          {enviando ? 'Guardando...' : 'Guardar contraseña'}
        </button>
        <Link to="/admin" className="flex items-center justify-center gap-1 text-xs text-[#6b6b6b] hover:underline">
          <FaArrowLeftLong aria-hidden="true" /> Volver al inicio de sesión
        </Link>
      </form>
    </Marco>
  );
}