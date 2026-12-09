import { useState, useEffect, lazy, Suspense, Component } from 'react';
import { Routes, Route, useNavigate, useParams, Navigate } from 'react-router-dom';
import Header from './components/layout/Header';
import HamburgerMenu from './components/layout/HamburgerMenu';
import CompanySelector from './components/layout/CompanySelector';
import WhatsAppButton from './components/shared/WhatsAppButton';
import AnuncioPopup from './components/shared/AnuncioPopup';
import InicioSection from './components/sections/InicioSection';
import NosotrosSection from './components/sections/NosotrosSection';
import ServiciosSection from './components/sections/ServiciosSection';
import MiembrosSection from './components/sections/MiembrosSection';
import PoliticasSection from './components/sections/PoliticasSection';
import ContactoSection from './components/sections/ContactoSection';
import MainPortal from './components/layout/MainPortal';
import Footer from './components/layout/Footer';
import AuthModal from './components/auth/AuthModal';
import SeguimientoModal from './components/portal/SeguimientoModal';
import ResetPasswordPage from './components/auth/ResetPasswordPage';
import { Home, LogIn, LogOut, User, ArrowLeftRight, Search } from 'lucide-react';
import { companiesData } from './data/companies';

// Carga diferida de los dashboards pesados — reduce ~180KB del bundle inicial
const AdminDashboard = lazy(() => import('./components/auth/AdminDashboard'));
const UserDashboard  = lazy(() => import('./components/auth/UserDashboard'));
const AsistenciaKiosk = lazy(() => import('./components/kiosk/AsistenciaKiosk'));

// ── Fallback de carga ─────────────────────────────────────────────────────────
function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-500 font-medium">Cargando...</p>
      </div>
    </div>
  );
}

// ── Error Boundary global ────────────────────────────────────────────────────
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-8">
          <div className="max-w-md text-center">
            <p className="text-5xl mb-4">⚠️</p>
            <h1 className="text-2xl font-bold text-slate-800 mb-2">Algo salió mal</h1>
            <p className="text-slate-500 mb-6">Ocurrió un error inesperado. Por favor recarga la página.</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Shared auth state ────────────────────────────────────────────────────────
function useAuth() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      // sessionStorage se limpia automáticamente al cerrar el navegador/pestaña
      // evitando que datos de otro usuario aparezcan en la misma computadora
      const session = sessionStorage.getItem('ecg_session');
      return session ? JSON.parse(session) : null;
    } catch {
      sessionStorage.removeItem('ecg_session');
      return null;
    }
  });

  const login = (user) => {
    sessionStorage.setItem('ecg_session', JSON.stringify(user));
    setCurrentUser(user);
  };

  const getActiveTokens = (userObj = currentUser) => {
    const tokens = [];
    if (userObj?.sessionToken) tokens.push(userObj.sessionToken);
    if (userObj?.impersonatedBy?.sessionToken) tokens.push(userObj.impersonatedBy.sessionToken);
    return [...new Set(tokens)];
  };

  const logout = async () => {
    const tokens = getActiveTokens();
    sessionStorage.removeItem('ecg_session');
    localStorage.removeItem('ecg_session');
    setCurrentUser(null);

    if (tokens.length > 0) {
      try {
        await fetch('/api/auth/logout?action=logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokens[0], tokens }),
          keepalive: true,
        });
      } catch { /* ignorar errores de red al cerrar sesión */ }
    }
  };

  // Cerrar sesión automáticamente en el servidor al cerrar la pestaña o navegador,
  // y restaurar/mantener activa si solo fue una recarga (F5) mediante heartbeat.
  useEffect(() => {
    const tokens = getActiveTokens(currentUser);
    if (tokens.length === 0) return;

    const sendHeartbeat = () => {
      const primaryToken = currentUser?.impersonatedBy?.sessionToken || currentUser?.sessionToken;
      if (!primaryToken) return;
      fetch('/api/auth/heartbeat?action=heartbeat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${primaryToken}`,
        },
        body: '{}',
      }).catch(() => {});
    };

    // Al montar (o tras recargar F5), confirmar que la sesión siga registrada en BD
    sendHeartbeat();
    const hbInterval = setInterval(sendHeartbeat, 5 * 60 * 1000);

    let sentUnload = false;
    const handleUnload = () => {
      if (sentUnload) return;
      sentUnload = true;
      const payload = JSON.stringify({ token: tokens[0], tokens });
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/auth/logout?action=logout', blob);
        } else {
          fetch('/api/auth/logout?action=logout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          });
        }
      } catch { /* ignorar */ }
    };

    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(hbInterval);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [currentUser?.sessionToken, currentUser?.impersonatedBy?.sessionToken]);

  const impersonate = (targetUser) => {
    const impersonated = { ...targetUser, impersonatedBy: currentUser };
    sessionStorage.setItem('ecg_session', JSON.stringify(impersonated));
    setCurrentUser(impersonated);
  };

  const stopImpersonating = () => {
    const original = currentUser?.impersonatedBy;
    if (!original) return;
    sessionStorage.setItem('ecg_session', JSON.stringify(original));
    setCurrentUser(original);
  };

  return { currentUser, login, logout, impersonate, stopImpersonating };
}

// ── Portal principal ─────────────────────────────────────────────────────────
function PortalView({ currentUser, onLogin, onLogout }) {
  const navigate = useNavigate();
  const [showAuth, setShowAuth] = useState(false);
  const [showSeguimiento, setShowSeguimiento] = useState(false);

  const handleLogin = (user) => {
    onLogin(user);
    if (user.role === 'admin') navigate('/admin');
    else navigate('/usuario');
  };

  const handleSelectCompany = (index) => {
    navigate(`/empresa/${companiesData[index].id}/inicio`);
  };

  return (
    <>
      <div className="fixed top-4 right-4 z-[200] flex items-center gap-2">
        <button
          onClick={() => setShowSeguimiento(true)}
          className="flex items-center gap-2 bg-white border border-slate-200 rounded-full px-4 py-2 shadow-sm text-sm font-semibold text-slate-600 hover:text-blue-600 hover:border-blue-300 transition-all"
        >
          <Search size={14} />
          Rastrear trabajo
        </button>
        {currentUser ? (
          <>
            <button
              onClick={() => navigate(currentUser.role === 'admin' ? '/admin' : '/usuario')}
              className="flex items-center gap-2 bg-white border border-slate-200 rounded-full px-4 py-2 shadow-sm text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-all"
            >
              <User size={14} className="text-blue-500" />
              {currentUser.name}
            </button>
            <button
              onClick={onLogout}
              className="flex items-center gap-2 bg-white border border-slate-200 rounded-full px-3 py-2 shadow-sm text-sm font-semibold text-slate-500 hover:text-red-600 hover:border-red-200 transition-all"
              title="Cerrar sesión"
            >
              <LogOut size={14} />
            </button>
          </>
        ) : (
          <button
            onClick={() => setShowAuth(true)}
            className="flex items-center gap-2 bg-white border border-slate-200 rounded-full px-4 py-2 shadow-sm text-sm font-semibold text-slate-600 hover:text-blue-600 hover:border-blue-300 transition-all"
          >
            <LogIn size={14} />
            Iniciar sesión
          </button>
        )}
      </div>

      <MainPortal companies={companiesData} onSelectCompany={handleSelectCompany} />

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onLogin={handleLogin} />}
      {showSeguimiento && <SeguimientoModal onClose={() => setShowSeguimiento(false)} />}
    </>
  );
}

// ── Vista empresa ────────────────────────────────────────────────────────────
function EmpresaView({ currentUser, onLogin, onLogout }) {
  const navigate = useNavigate();
  const { id, seccion } = useParams();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showAuth, setShowAuth] = useState(false);

  const companyIndex = companiesData.findIndex((c) => String(c.id) === String(id));
  const company = companiesData[companyIndex] ?? companiesData[0];
  const activeSection = seccion || 'inicio';
  // El destino del popup sigue el patrón 'empresa_N' que usa la API
  const popupDestino = `empresa_${company?.id}`;

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Scroll al cambiar sección
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [seccion]);

  const handleLogin = (user) => {
    onLogin(user);
    if (user.role === 'admin') navigate('/admin');
    else navigate('/usuario');
  };

  const setActiveSection = (s) => {
    navigate(`/empresa/${id}/${s}`);
  };

  const setActiveCompany = (index) => {
    navigate(`/empresa/${companiesData[index].id}/${activeSection}`);
  };

  if (companyIndex === -1) return <Navigate to="/" replace />;

  const renderSection = () => {
    switch (activeSection) {
      case 'inicio':    return <InicioSection company={company} />;
      case 'nosotros':  return <NosotrosSection company={company} />;
      case 'servicios': return <ServiciosSection company={company} />;
      case 'miembros':  return <MiembrosSection company={company} />;
      case 'politicas': return <PoliticasSection company={company} />;
      case 'contacto':  return <ContactoSection company={company} />;
      default:          return <InicioSection company={company} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 animate-fadeIn">
      <Header
        company={company}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        scrolled={scrolled}
      />

      <HamburgerMenu
        company={company}
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        currentUser={currentUser}
        onOpenAuth={() => { setMenuOpen(false); setShowAuth(true); }}
        onLogout={onLogout}
      />

      <button
        onClick={() => navigate('/')}
        className="fixed bottom-24 left-6 z-[150] bg-white text-gray-700 p-4 rounded-full shadow-2xl border border-gray-100 hover:scale-110 transition-all group"
        title="Regresar al Portal Central"
      >
        <Home size={24} className="group-hover:text-blue-600" />
      </button>

      <CompanySelector
        companies={companiesData}
        activeCompany={companyIndex}
        setActiveCompany={setActiveCompany}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="animate-fadeIn">
          {renderSection()}
        </div>
      </main>

      <WhatsAppButton
        phone={company.phone}
        companyName={company.name}
      />

      <Footer company={company} />

      {/* Popup de anuncios de la empresa — cargado dinámicamente desde Supabase */}
      <AnuncioPopup
        destino={popupDestino}
        popupId={`empresa-${company.id}`}
        delay={1200}
      />

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onLogin={handleLogin} />}
    </div>
  );
}

// ── Redirect /empresa/:id → /empresa/:id/inicio ─────────────────────────────
function EmpresaRedirect() {
  const { id } = useParams();
  return <Navigate to={`/empresa/${id}/inicio`} replace />;
}

// ── Banner de impersonación ───────────────────────────────────────────────────
function ImpersonationBanner({ currentUser, onStop }) {
  if (!currentUser?.impersonatedBy) return null;
  return (
    <div className="fixed bottom-0 left-0 right-0 z-[1000] bg-amber-500 text-white px-4 py-2.5 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <ArrowLeftRight size={16} />
        Viendo como: <span className="font-black">{currentUser.name}</span>
        <span className="opacity-75">({currentUser.email})</span>
      </div>
      <button
        onClick={onStop}
        className="bg-white text-amber-600 font-black text-xs px-3 py-1.5 rounded-lg hover:bg-amber-50 transition-colors"
      >
        Volver a mi sesión
      </button>
    </div>
  );
}

// ── App raíz con rutas ───────────────────────────────────────────────────────
function App() {
  const navigate = useNavigate();
  const { currentUser, login, logout, impersonate, stopImpersonating } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleImpersonate = (targetUser) => {
    impersonate(targetUser);
    if (targetUser.role === 'admin') navigate('/admin');
    else navigate('/usuario');
  };

  const handleStopImpersonating = () => {
    stopImpersonating();
    navigate('/admin');
  };

  return (
    <ErrorBoundary>
    <>
    <ImpersonationBanner currentUser={currentUser} onStop={handleStopImpersonating} />
    <Suspense fallback={<LoadingFallback />}>
    <Routes>
      <Route
        path="/"
        element={<PortalView currentUser={currentUser} onLogin={login} onLogout={handleLogout} />}
      />
      <Route
        path="/empresa/:id/:seccion"
        element={<EmpresaView currentUser={currentUser} onLogin={login} onLogout={handleLogout} />}
      />
      <Route
        path="/empresa/:id"
        element={<EmpresaRedirect />}
      />
      <Route
        path="/admin"
        element={
          currentUser?.role === 'admin'
            ? <AdminDashboard currentUser={currentUser} onGoToPortal={() => navigate('/')} onLogout={handleLogout} onImpersonate={handleImpersonate} />
            : <Navigate to="/" replace />
        }
      />
      <Route
        path="/usuario"
        element={
          currentUser
            ? <UserDashboard
                currentUser={currentUser}
                onGoToPortal={() => navigate('/')}
                onSelectCompany={(index) => navigate(`/empresa/${companiesData[index].id}/inicio`)}
                onLogout={handleLogout}
              />
            : <Navigate to="/" replace />
        }
      />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/asistencia" element={<AsistenciaKiosk />} />
      <Route path="/kiosco" element={<AsistenciaKiosk />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </>
    </ErrorBoundary>
  );
}

export default App;
