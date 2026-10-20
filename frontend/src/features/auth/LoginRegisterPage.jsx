import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import '../../styles/pages/LoginRegister.css';
import { FaLinkedinIn } from 'react-icons/fa';
import { FcGoogle } from 'react-icons/fc';
import { FiMail, FiLock } from 'react-icons/fi';
import { useAuth } from '../../contexts/AuthContext';

const LoginRegisterPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isLogin, setIsLogin] = useState(searchParams.get('mode') !== 'register');
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    setIsLogin(searchParams.get('mode') !== 'register');
  }, [searchParams]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await login({
        email: formData.email,
        password: formData.password
      });

      if (result?.success) {
        const role = result.activeMembership?.role || '';

        if (['ADMIN', 'PROPIETARIO'].includes(role)) {
          navigate('/admindashboard');
        } else if (!result.activeMembership) {
          setError('Tu cuenta no tiene acceso a ninguna estación. Contacta al administrador.');
        } else {
          navigate('/');
        }
      }
    } catch (err) {
      const backendMessage = err?.response?.data?.errors?.[0]?.message;
      const fallbackMessage = err?.response?.data?.message || err?.message || 'Ocurrió un error inesperado';
      setError(backendMessage || fallbackMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="loginregister">
      <div className={`loginregister-container ${isLogin ? '' : 'toggle'}`}>
        <div className="login-register loginregister-container-form">
          <form className={`loginregister-sign-in ${isLogin ? '' : 'hidden'}`} onSubmit={handleSubmit}>
            <div className="loginregister-brand-pill">KORE Station</div>
            <h2>Iniciar Sesión</h2>
            <p className="loginregister-subtitle">Accede a tu panel con seguridad y estilo.</p>
            <div className="loginregister-social-networks">
              <span className="social-icon linkedin"><FaLinkedinIn /></span>
              <span className="social-icon social-google" aria-label="Google"><FcGoogle /></span>
            </div>
            <span>Use su correo y contraseña</span>
            {error && <p style={{ color: '#ff6b6b', fontSize: '0.9rem' }}>{error}</p>}
            <div className="loginregister-container-input">
              <FiMail className="input-icon" />
              <input type="email" name="email" placeholder="Email" value={formData.email} onChange={handleChange} />
            </div>
            <div className="loginregister-container-input">
              <FiLock className="input-icon" />
              <input type="password" name="password" placeholder="Contraseña" value={formData.password} onChange={handleChange} />
            </div>
            <a href="#">¿Olvidaste tu contraseña?</a>
            <button type="submit" className="loginregister-button" disabled={loading}>
              {loading ? 'Procesando...' : 'INICIAR SESIÓN'}
            </button>
          </form>
        </div>

        <div className="loginregister-container-form">
          <div className={`loginregister-sign-up ${isLogin ? 'hidden' : ''}`}>
            <div className="loginregister-brand-pill">KORE Station</div>
            <h2>Acceso por invitación</h2>
            <p className="loginregister-subtitle">
              Las cuentas las crea el propietario o administrador de cada estación,
              con el rol que corresponde a tu cargo.
            </p>
            <span>Si necesitas acceso, solicítalo al responsable de tu estación.</span>
            <button type="button" className="loginregister-button" onClick={() => setSearchParams({ mode: 'login' })}>
              YA TENGO CUENTA
            </button>
          </div>
        </div>

        <div className="loginregister-container-welcome">
          <div className="loginregister-welcome-sign-up loginregister-welcome">
            <h3>¡Bienvenido!</h3>
            <p>¿Aún no tienes cuenta? Conoce cómo obtener acceso a tu estación</p>
            <button className="loginregister-button" id="loginregister-btn-sign-up" onClick={() => setSearchParams({ mode: 'register' })}>Solicitar acceso</button>
          </div>

          <div className="loginregister-welcome-sign-in loginregister-welcome">
            <h3>¡Hola!</h3>
            <p>Ingresa con la cuenta que te asignó tu estación</p>
            <button className="loginregister-button" id="loginregister-btn-sign-in" onClick={() => setSearchParams({ mode: 'login' })}>Iniciar Sesión</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginRegisterPage;
