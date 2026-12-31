import { useState, useEffect, lazy, Suspense, Component } from "react";
import { ArrowLeft } from 'lucide-react';

const SessionStartPage = lazy(() => import('./pages/SessionStartPage'));
const TraineeDashboard = lazy(() => import('./pages/TraineeDashboard'));
const TrainerDashboard = lazy(() => import('./pages/DashboardPage'));
const OrionStarsPanel = lazy(() => import('./components/games/OrionStarsPanel'));
const GoldenDragonPanel = lazy(() => import('./components/games/GoldenDragonPanel'));
const VblinkPanel = lazy(() => import('./components/games/VblinkPanel'));
const HubPage = lazy(() => import('./pages/HubPage'));
import SimulatorIdentityBoundary from './components/hub/SimulatorIdentityBoundary';
import { HubLocaleProvider, HubLanguageSwitch } from './i18n/HubLanguageProvider';
import { useHubLocale } from './i18n/HubLocaleContext';

import { SESSION_KEY } from './domain/simulatorSession';

const AUTH_REQUIRED = import.meta.env.PROD || import.meta.env.VITE_TREZ_AUTH_REQUIRED === 'true';
const HUB_AVAILABLE = AUTH_REQUIRED || import.meta.env.VITE_TREZ_HUB_ENABLED === 'true';

// The trainer console now lives in the Hub. Keep old bookmarks working; the
// standalone page remains only for the local prototype without identities.
if (AUTH_REQUIRED && window.location.pathname === '/trainer') {
  window.history.replaceState(null, '', '/hub#hub-simulator');
}

function getDocumentTitle(path) {
  if (/^\/games\/orion-stars\/[^/]+$/.test(path)) {
    return 'Orion Stars';
  }

  if (/^\/games\/vblink\/[^/]+$/.test(path)) {
    return 'Vblink';
  }

  if (/^\/games\/golden-dragon\/[^/]+$/.test(path)) {
    return 'Golden Dragon';
  }

  if (path === '/hub' || path.startsWith('/hub/')) {
    return 'Trez Training Hub';
  }

  if (path === '/trainer') {
    return 'Trez Trainer Dashboard';
  }

  return 'Trez Operator Simulator';
}

function SimulatorApp({ identity }) {
  const {t}=useHubLocale();
  // ⚡ Keep track of the path in a state variable so React re-renders when it shifts
  const [currentPath, setCurrentPath] = useState(window.location.pathname);
  const hubEnabled = import.meta.env.VITE_TREZ_HUB_ENABLED === 'true';
  const isHubRoute = hubEnabled && (currentPath === '/hub' || currentPath.startsWith('/hub/'));

  // Restore session from localStorage on first load
  const [session, setSession] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    document.title = t(getDocumentTitle(currentPath));
  }, [currentPath,t]);

  // Listen to popstate events (when browser back/forward buttons or pushState triggers occur)
  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('locationchange', handleLocationChange);

    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('locationchange', handleLocationChange);
    };
  }, []);

  // Persist session to localStorage whenever it changes
  useEffect(() => {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }

    window.dispatchEvent(
      new CustomEvent('casino_trainer_session_update', {
        detail: session || null
      })
    );
  }, [session]);

  const [submitted, setSubmitted] = useState(false);
  const handleSessionCreated = (newSession) => {
    setSubmitted(false);
    setSession(newSession);
  };

  const handleSessionEnded = (outcome) => {
    setSubmitted(outcome === 'submitted');
    setSession(null);
  };

  // ── Route matching ──────────────────────────────────────────────────────────
  const gameMatch = currentPath.match(/^\/games\/orion-stars\/([^/]+)$/);
  const goldenDragonMatch = currentPath.match(/^\/games\/golden-dragon\/([^/]+)$/);
  const vblinkMatch = currentPath.match(/^\/games\/vblink\/([^/]+)$/);
  const isTrainer = currentPath === "/trainer";

  if (isHubRoute) return <HubPage />;

  if (gameMatch) return <SimulatorWorkspace><OrionStarsPanel session={session} sessionId={gameMatch[1]} /></SimulatorWorkspace>;
  if (goldenDragonMatch) return <SimulatorWorkspace><GoldenDragonPanel session={session} sessionId={goldenDragonMatch[1]} /></SimulatorWorkspace>;
  if (vblinkMatch) return <SimulatorWorkspace><VblinkPanel session={session} sessionId={vblinkMatch[1]} /></SimulatorWorkspace>;
  
  // 🔒 Secure the trainer view utilizing your protection layer
  if (isTrainer) {
    return <SimulatorWorkspace><TrainerDashboard /></SimulatorWorkspace>;
  }

  if (!session) {
    return <SimulatorWorkspace hubHref="/hub#/practice"><SessionStartPage identity={identity} submitted={submitted} onSessionCreated={handleSessionCreated} /></SimulatorWorkspace>;
  }

  return <SimulatorWorkspace hubHref="/hub#/practice" sessionActive><TraineeDashboard session={session} hubHref={HUB_AVAILABLE ? '/hub#/practice' : undefined} onSessionEnded={handleSessionEnded} /></SimulatorWorkspace>;
}

// Game windows open in their own tab and keep only the language control.
function SimulatorWorkspace({children,hubHref,sessionActive=false}){
  const {t}=useHubLocale();
  return <div className="simulator-workspace">
    <div className="simulator-language-toolbar">
      {HUB_AVAILABLE&&hubHref&&<nav aria-label={t('Trez Training Hub')}><a href={hubHref}><ArrowLeft size={16} aria-hidden="true"/>{t('Back to Training Hub')}</a>{sessionActive&&<span>{t('Your session timer keeps running if you leave.')}</span>}</nav>}
      <HubLanguageSwitch/>
    </div>
    <div className="simulator-workspace-body">{children}</div>
  </div>;
}

function AppContent(){
  const path=window.location.pathname;
  if(AUTH_REQUIRED){
    if(path==='/'||path==='/hub'||path.startsWith('/hub/'))return <HubPage/>;
    return <SimulatorIdentityBoundary>{identity=><SimulatorApp identity={identity}/>}</SimulatorIdentityBoundary>;
  }
  return <SimulatorApp/>;
}

class ApplicationBoundary extends Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<ApplicationError/>:this.props.children;}
}
function ApplicationError(){
  const {t}=useHubLocale();
  return <main className="hub-state-page text-slate-100"><h1>{t('Workspace could not load')}</h1><p>{t('Reload to get the latest application files. Saved progress remains on the server.')}</p><button type="button" onClick={()=>window.location.reload()}>{t('Reload application')}</button></main>;
}
function ApplicationLoading(){
  const {t}=useHubLocale();
  return <main className="p-4 text-slate-100" aria-busy="true"><p role="status">{t('Loading…')}</p></main>;
}
export default function App(){return <HubLocaleProvider><ApplicationBoundary><Suspense fallback={<ApplicationLoading/>}><AppContent/></Suspense></ApplicationBoundary></HubLocaleProvider>;}
