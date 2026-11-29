import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FaInstagram, FaMugHot, FaRightToBracket } from 'react-icons/fa6';
import { BrandLogo } from './BrandLogo';


export function SiteLayout({children}:{children:ReactNode}) {
  return (
    <>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand-link" href="/" aria-label="Café Cabra, inicio"><BrandLogo /></a>
          <nav aria-label="Navegación principal">
            <Link to="/admin" className="nav-admin"><FaRightToBracket aria-hidden="true" /> Acceso admin</Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="site-footer">
        <div className="container footer-inner">
          <div><Link className="brand-link" to="/" aria-label="Café Cabra, inicio"><BrandLogo /></Link><p>Café de especialidad. Aprendizaje compartido.</p></div>
          <div className="footer-links"><a href="https://cafecabra.cl" target="_blank" rel="noreferrer"><FaMugHot aria-hidden="true" /> Visita nuestra cafetería</a><a href="https://www.instagram.com/cafecabra/" target="_blank" rel="noreferrer"><FaInstagram aria-hidden="true" /> Instagram</a></div>
        </div>
      </footer>
    </>
  );
}