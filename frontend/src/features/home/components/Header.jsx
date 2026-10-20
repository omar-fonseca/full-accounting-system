import { useNavigate, Link } from 'react-router-dom';
import '../../../styles/pages/HomeInicial.css';

const Header = () => {
  const navigate = useNavigate();

  return (
    <header className="header-inicial">
      <div className="home-inicial">
        <div className="home-container container-header">
          <p className="logo">Accounting.SC</p>
          <nav>
            <Link to="/">Inicio</Link>
            <Link to="/servicios">Servicios</Link>
            <Link to="/contactos">Contactos</Link>
            <button className="button" onClick={() => navigate('/login')}>Iniciar sesión</button>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
