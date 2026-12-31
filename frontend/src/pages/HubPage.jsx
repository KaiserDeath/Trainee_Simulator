import {createCoachingSession} from '../components/hub/coachingSession';
import {CoachingSessionContext} from '../components/hub/CoachingSessionContext';
import {createHubNavigation} from '../components/hub/hubNavigation';
import HubLeaveDialog from '../components/hub/HubLeaveDialog';
import HubLearnerDetail from '../components/hub/HubLearnerDetail';
import HubSystemStatus from '../components/hub/HubSystemStatus';
import HubWorkspacePanel from '../components/hub/HubWorkspacePanel';
import {hubText} from '../i18n/hubLocale';
import {hubServerMessage} from '../i18n/hubLocale';
import {hubMessage} from '../i18n/hubLocale';
import {useHubLocale} from '../i18n/HubLocaleContext';
import {HubLanguageSwitch} from '../i18n/HubLanguageProvider';
import {hubValidationMessage} from '../i18n/hubLocale';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Activity, BookOpen, ChartNoAxesColumn, MonitorPlay, ChevronDown, ClipboardCheck, Images, LayoutGrid, Menu, MessagesSquare, Settings2, ShieldCheck, UserRound, UsersRound } from 'lucide-react';
import {
  completeHubActivity,
  approveHubAddCreditsPractice,
  cancelHubAddCreditsPractice,
  approveHubWithdrawCreditsPractice,
  cancelHubWithdrawCreditsPractice,
  getHubAuditorAttempt,
  getHubAuditorOverview,
  getHubAuditorSimulatorSession,
  getHubAuditorTraineeLearningRecords,
  getHubContext,
  getHubLearningPath,
  getHubTrainerLearners,
  loginHub,
  logoutHub,
  submitHubRefreshBalance,
} from '../api/client';
import HubAdminAccounts from '../components/hub/HubAdminAccounts';
import HubTrainerSupport from '../components/hub/HubTrainerSupport';
import HubAdministratorConfiguration from '../components/hub/HubAdministratorConfiguration';
import HubAssessmentManagement from '../components/hub/HubAssessmentManagement';
import HubAuditorOverview from '../components/hub/HubAuditorOverview';
import HubLearnerWorkspace from '../components/hub/HubLearnerWorkspace';
import {normaliseLearningPaths} from '../components/hub/hubLearningModel';
import HubPasswordPanel from '../components/hub/HubPasswordPanel';
import HubSignInRecovery from '../components/hub/HubSignInRecovery';
import HubTrainerPanels from '../components/hub/HubTrainerPanels';
import {HubTabs, HubTrainerHeader} from '../components/hub/HubTrainerPage';
import {simulatorTabs, trainerPages, trainerSection} from '../components/hub/trainerModel';
import HubStaffHome from '../components/hub/HubStaffHome';
import HubStudioCourses from '../components/hub/HubStudioCourses';
import HubStudioAssignments from '../components/hub/HubStudioAssignments';
import HubCoachingWorkspace from '../components/hub/HubCoachingWorkspace';
import HubPolicyStudio from '../components/hub/HubPolicyStudio';
import HubMediaLibrary from '../components/hub/HubMediaLibrary';
import HubCohorts from '../components/hub/HubCohorts';
import {simulatorHref, simulatorRoute} from '../components/hub/simulatorRoute';
import '../styles/hub.css';
import '../styles/hub-theme.css';
import '../styles/hub-learner.css';
import '../styles/hub-trainer.css';

// Trainer-only tools; learners never download them.
const SimulatorConsole = lazy(() => import('./DashboardPage'));

const TRAINER_ROLE = 'TRAINER';
const POSTULANTE_ROLE = 'POSTULANTE';
const ADMIN_ROLE = 'ADMIN';
const RRHH_ROLE = 'RRHH';

const STAFF_VIEW_COPY = {
  en: {
    brandSubtitle: 'Foundation preview',
    currentIdentity: 'Current server identity',
    serverIdentity: 'Server identity',
    signOut: 'Sign out',
    administratorView: 'ADMIN view',
    languageLabel: 'Language / Idioma',
    footerStatus: 'Working product name — subject to Trez validation',
    simulatorLink: 'Open Operator Simulator',
    auditorView: 'RRHH view',
  },
};

const unavailableCopy = (error) => {
  const status = error?.response?.status;

  if (status === 401) {
    return {
      title: 'Sign in to continue',
      message: 'Sign in with your assigned username and password.',
      canSignIn: true,
    };
  }

  if (status === 403) {
    return {
      title: 'Hub access unavailable',
      message: 'Your account does not have Hub access. Contact your trainer.',
    };
  }

  return {
    title: 'Training Hub is not configured',
    message: 'Training is temporarily unavailable. Try again or contact your trainer.',
  };
};

const normaliseContext = (data) => ({
  available: data?.available ?? data?.configured ?? true,
  recoveryAvailable: data?.accountRecoveryAvailable ?? true,
  studioAvailable: data?.studioAvailable === true,
  identity: data?.identity || data?.user || (data?.subject ? {
    id: data.subject.id,
    displayName: data.subject.displayName,
    username: data.subject.username,
    preferredLocale: data.subject.preferredLocale,
    mustChangePassword: data.subject.mustChangePassword,
    roles: data.subject.roles || [],
  } : null),
  message: data?.message,
});

const identityRoles = (identity) => {
  const roles = identity?.roles || (identity?.role ? [identity.role] : []);
  return roles.map((role) => String(role).toUpperCase());
};

const workspaceIcons = {
  people: UsersRound, system: Activity, curriculum: BookOpen, media: Images, policies: ShieldCheck,
  profile: Settings2, home: LayoutGrid, management: UsersRound, coaching: MessagesSquare,
  evaluations: ClipboardCheck, reports: ChartNoAxesColumn,
  'auditor-title': ShieldCheck, groups: UsersRound, assignments: ClipboardCheck,
  simulator: MonitorPlay,
};

export default function HubPage() {
  const {t,locale,setIdentity,contentTranslationUnavailable,contentTranslationIssues} = useHubLocale();
  useEffect(()=>{document.title=t('Trez Training Hub');},[t]);
  const localizeValidity=event=>event.target.setCustomValidity?.(t(hubValidationMessage(event.target.validity)));
  const clearValidity=event=>event.target.setCustomValidity?.('');
  const [context, setContext] = useState(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [workspaceRole,setWorkspaceRole]=useState(null);
  const [directoryReturn,setDirectoryReturn]=useState({hash:'#hub-management',scroll:0});
  const [staffSection,setStaffSection]=useState(()=>window.location.hash.replace('#hub-',''));
  const [coachingSession] = useState(createCoachingSession);
  const coachingDraft = useSyncExternalStore(coachingSession.subscribe,coachingSession.getSnapshot);
  const navigation = useRef(null);
  const openSimulator = useCallback((section,sessionId)=>{
    void navigation.current?.request(simulatorHref(section,sessionId)).then(moved=>{
      if(!moved)return;window.scrollTo(0,0);
      requestAnimationFrame(()=>{const heading=document.querySelector('.trainer-console h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}});
    });
  },[]);
  const openStudioCourse = useCallback(id=>navigation.current?.request(id?`#hub-curriculum/${id}`:'#hub-curriculum'),[]);
  const [navigationSupported] = useState(()=>Boolean(window.navigation?.currentEntry?.key && window.navigation?.traverseTo));
  const [leaveDecision,setLeaveDecision] = useState(false);
  const leaveResolver = useRef(null);
  const confirmLeave = useCallback(()=>{
    if(!coachingSession.dirty()) return Promise.resolve(true);
    if(leaveResolver.current) return Promise.resolve(false);
    setLeaveDecision(true);
    return new Promise(resolve=>{leaveResolver.current=resolve;});
  },[coachingSession]);
  const resolveLeave = useCallback(discard=>{
    if(discard && ['saving','unknown'].includes(coachingSession.getSnapshot().status)) return;
    if(discard) coachingSession.clear();
    const resolve=leaveResolver.current;leaveResolver.current=null;setLeaveDecision(false);resolve?.(discard);
  },[coachingSession]);
  useEffect(()=>{
    navigation.current=createHubNavigation({
      shouldBlock:target=>{
        if(!coachingSession.dirty())return false;
        const id=encodeURIComponent(coachingSession.getSnapshot().learnerId);
        const sameDocument=target.origin===window.location.origin&&target.pathname===window.location.pathname&&target.search===window.location.search;
        const detail=/^#hub-detail\/([^/]+)(?:\/(overview|learning|evaluations|evidence|simulator|coaching|account))?(?:\?([^#]*))?$/.exec(target.hash);
        return !(sameDocument&&(target.hash==='#hub-main-content'||detail?.[1]===id||(window.location.hash==='#hub-coaching'&&target.hash==='#hub-coaching')));
      },
      confirmLeave,
      onChange:hash=>{if(hash!=='#hub-main-content')setStaffSection(hash.replace('#hub-',''));},
    });
    const unload=event=>{if(coachingSession.dirty()){event.preventDefault();event.returnValue='';}};
    const hide=()=>coachingSession.clear();
    const show=event=>{if(event.persisted)window.location.reload();};
    window.addEventListener('beforeunload',unload);
    window.addEventListener('pagehide',hide);
    window.addEventListener('pageshow',show);
    return()=>{navigation.current.dispose();window.removeEventListener('beforeunload',unload);window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',show);};
  },[coachingSession,confirmLeave]);
  useEffect(()=>{coachingSession.setActor(context?.identity?.id||null);},[coachingSession,context?.identity?.id]);

  const [paths, setPaths] = useState([]);
  const [assessmentOpen,setAssessmentOpen]=useState(false);
  const [learnerNavigation,setLearnerNavigation]=useState(null);
  const [busyActivityId, setBusyActivityId] = useState(null);
  const [trainerLearners, setTrainerLearners] = useState(null);
  const [directoryPage,setDirectoryPage]=useState(null);
  const [directorySearch,setDirectorySearch]=useState('');
  const [snapshotUpdatedAt, setSnapshotUpdatedAt] = useState(null);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [translationReloading,setTranslationReloading]=useState(false);
  const [trainerUnavailable, setTrainerUnavailable] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginStatus, setLoginStatus] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [auditorOverview, setAuditorOverview] = useState(null);
  const [auditorOverviewCursors, setAuditorOverviewCursors] = useState({
    postulanteCursor: null,
    sessionCursor: null,
  });
  const [auditorOverviewHistory, setAuditorOverviewHistory] = useState({
    postulanteCursor: [],
    sessionCursor: [],
  });
  const [auditorReport, setAuditorReport] = useState(null);
  const [auditorReportSessionId, setAuditorReportSessionId] = useState(null);
  const [auditorReportCursors, setAuditorReportCursors] = useState({
    operationCursor: null,
    actionCursor: null,
  });
  const [auditorReportHistory, setAuditorReportHistory] = useState({
    operationCursor: [],
    actionCursor: [],
  });
  const [auditorLearningRecord, setAuditorLearningRecord] = useState(null);
  const [auditorLearningIdentityId, setAuditorLearningIdentityId] = useState(null);
  const [auditorLearningCursors, setAuditorLearningCursors] = useState({
    moduleCursor: null,
    attemptCursor: null,
  });
  const [auditorLearningHistory, setAuditorLearningHistory] = useState({
    moduleCursor: [],
    attemptCursor: [],
  });
  const [auditorAttempt, setAuditorAttempt] = useState(null);
  const [auditorAttemptId, setAuditorAttemptId] = useState(null);
  const [auditorAttemptCursors, setAuditorAttemptCursors] = useState({
    activityCursor: null,
    evidenceCursor: null,
    artifactCursor: null,
  });
  const [auditorAttemptHistory, setAuditorAttemptHistory] = useState({
    activityCursor: [],
    evidenceCursor: [],
    artifactCursor: [],
  });
  const [auditorDetailLoading, setAuditorDetailLoading] = useState(false);
  const [auditorDetailError, setAuditorDetailError] = useState('');
  useEffect(()=>{
    const invalidate=event=>{
      coachingSession.setActor(null);resolveLeave(false);setContext(null);
      setError(unavailableCopy({response:{status:event.detail.status}}));
    };
    window.addEventListener('trez-hub-access-lost',invalidate);
    return()=>window.removeEventListener('trez-hub-access-lost',invalidate);
  },[coachingSession,resolveLeave]);
  const pendingCompletionKeys = useRef(new Map());

  const loadPath = useCallback(async () => {
    const response = await getHubLearningPath();
    const nextPaths=normaliseLearningPaths(response.data);setPaths(nextPaths);return nextPaths;
  }, []);
  async function refreshContentTranslations(){setTranslationReloading(true);try{await loadPath();}catch{setNotice(hubMessage('Translations could not be refreshed. Your entries remain in this view.'));}finally{setTranslationReloading(false);}}

  const loadAuditorOverview = useCallback(async (cursors = {}) => {
    const response = await getHubAuditorOverview(cursors);
    setAuditorOverview(response.data);
    return response.data;
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const contextResponse = await getHubContext();
        if (cancelled) return;
        const nextContext = normaliseContext(contextResponse.data);
        if (nextContext.identity?.mustChangePassword) {setContext(nextContext);setLoading(false);return;}

        if (!nextContext.available || !nextContext.identity) {
          setError({
            title: 'Training Hub is not configured',
            message: nextContext.message || 'Authentication and identity provisioning must be configured by Trez before this Hub can load assigned training.',
          });
          return;
        }

        setContext(nextContext);
        const roles = identityRoles(nextContext.identity);
        setIdentity(nextContext.identity);
        // A simulator link opens the trainer workspace even when it is not the account's default.
        const opensSimulator = roles.includes(TRAINER_ROLE) && simulatorRoute(window.location.hash.replace('#hub-', ''));
        if (opensSimulator) setWorkspaceRole(TRAINER_ROLE);
        if (roles.includes(POSTULANTE_ROLE) && !opensSimulator) {
          await loadPath();
        } else if (roles.includes(RRHH_ROLE)) {
          // Directory diagnostics can load while an author starts using Courses.
          setLoading(false);
          try {
            const learnersResponse = await getHubTrainerLearners();
            if (!cancelled) {setTrainerLearners(learnersResponse.data.postulantes || learnersResponse.data || []);setDirectoryPage(learnersResponse.data.page); setSnapshotUpdatedAt(new Date().toISOString());}
          } catch (trainerError) {
            if (!cancelled) setTrainerUnavailable({
              serverMessage: trainerError?.response?.data?.error?.message,
            });
          }
          await loadAuditorOverview().catch(() => { if (!cancelled) setNotice(hubMessage('The audit overview could not be loaded.')); });
        } else if (!roles.includes(ADMIN_ROLE) && !roles.includes(TRAINER_ROLE)) {
          setError({
            title: 'Hub access unavailable',
            message: 'This authenticated server identity does not have an implemented Hub experience.',
          });
        }
      } catch (loadError) {
        if (!cancelled) setError(unavailableCopy(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [loadAuditorOverview, loadPath,setIdentity]);

  const changeAuditorOverviewPage = async (stream, direction) => {
    const cursorKey = stream === 'postulantes' ? 'postulanteCursor' : 'sessionCursor';
    const pageKey = stream === 'postulantes' ? 'postulantes' : 'legacySimulatorSessions';
    const history = auditorOverviewHistory[cursorKey];
    const nextCursor = direction === 'next'
      ? auditorOverview?.pageInfo?.[pageKey]?.nextCursor
      : history.at(-1) || null;
    if (direction === 'next' && !nextCursor) return;

    const nextCursors = { ...auditorOverviewCursors, [cursorKey]: nextCursor };
    await loadAuditorOverview(nextCursors);
    setAuditorOverviewCursors(nextCursors);
    setAuditorOverviewHistory((current) => ({
      ...current,
      [cursorKey]: direction === 'next'
        ? [...current[cursorKey], auditorOverviewCursors[cursorKey]]
        : current[cursorKey].slice(0, -1),
    }));
  };

  const loadAuditorSessionReport = async (sessionId, cursors = {}, reset = true) => {
    setAuditorDetailLoading(true);
    setAuditorDetailError('');
    setAuditorAttempt(null);
    try {
      const response = await getHubAuditorSimulatorSession(sessionId, cursors);
      setAuditorReport(response.data);
      setAuditorReportSessionId(sessionId);
      if (reset) {
        setAuditorReportCursors({ operationCursor: null, actionCursor: null });
        setAuditorReportHistory({ operationCursor: [], actionCursor: [] });
      }
    } catch (detailError) {
      setAuditorReport(null);
      setAuditorDetailError(
        hubServerMessage(detailError?.response?.data?.error?.message ||
        hubMessage("The read-only simulator report could not be loaded."), hubMessage("The read-only simulator report could not be loaded."))
      );
    } finally {
      setAuditorDetailLoading(false);
    }
  };

  const changeAuditorReportPage = async (stream, direction) => {
    const streamConfig = {
      operations: ['operationCursor', 'operations'],
      auditLog: ['actionCursor', 'auditLog'],
    };
    const [cursorKey, pageKey] = streamConfig[stream];
    const history = auditorReportHistory[cursorKey];
    const nextCursor = direction === 'next'
      ? auditorReport?.pageInfo?.[pageKey]?.nextCursor
      : history.at(-1) || null;
    if (direction === 'next' && !nextCursor) return;
    const nextCursors = { ...auditorReportCursors, [cursorKey]: nextCursor };
    await loadAuditorSessionReport(auditorReportSessionId, nextCursors, false);
    setAuditorReportCursors(nextCursors);
    setAuditorReportHistory((current) => ({
      ...current,
      [cursorKey]: direction === 'next'
        ? [...current[cursorKey], auditorReportCursors[cursorKey]]
        : current[cursorKey].slice(0, -1),
    }));
  };

  const loadAuditorLearningRecord = async (identityId, cursors = {}, reset = true) => {
    setAuditorDetailLoading(true);
    setAuditorDetailError('');
    setAuditorReport(null);
    setAuditorAttempt(null);
    try {
      const response = await getHubAuditorTraineeLearningRecords(identityId, cursors);
      setAuditorLearningRecord(response.data);
      setAuditorLearningIdentityId(identityId);
      if (reset) {
        setAuditorLearningCursors({ moduleCursor: null, attemptCursor: null });
        setAuditorLearningHistory({ moduleCursor: [], attemptCursor: [] });
      }
    } catch (detailError) {
      setAuditorLearningRecord(null);
      setAuditorDetailError(
        hubServerMessage(detailError?.response?.data?.error?.message ||
        hubMessage("The read-only Postulante record could not be loaded."), hubMessage("The read-only Postulante record could not be loaded."))
      );
    } finally {
      setAuditorDetailLoading(false);
    }
  };

  const changeAuditorLearningPage = async (stream, direction) => {
    const streamConfig = {
      moduleRecords: ['moduleCursor', 'moduleRecords'],
      attempts: ['attemptCursor', 'attempts'],
    };
    const [cursorKey, pageKey] = streamConfig[stream];
    const history = auditorLearningHistory[cursorKey];
    const nextCursor = direction === 'next'
      ? auditorLearningRecord?.pageInfo?.[pageKey]?.nextCursor
      : history.at(-1) || null;
    if (direction === 'next' && !nextCursor) return;
    const nextCursors = { ...auditorLearningCursors, [cursorKey]: nextCursor };
    await loadAuditorLearningRecord(auditorLearningIdentityId, nextCursors, false);
    setAuditorLearningCursors(nextCursors);
    setAuditorLearningHistory((current) => ({
      ...current,
      [cursorKey]: direction === 'next'
        ? [...current[cursorKey], auditorLearningCursors[cursorKey]]
        : current[cursorKey].slice(0, -1),
    }));
  };

  const loadAuditorAttempt = async (attemptId, cursors = {}, reset = true) => {
    setAuditorDetailLoading(true);
    setAuditorDetailError('');
    setAuditorReport(null);
    try {
      const response = await getHubAuditorAttempt(attemptId, cursors);
      setAuditorAttempt(response.data);
      setAuditorAttemptId(attemptId);
      if (reset) {
        setAuditorAttemptCursors({
          activityCursor: null,
          evidenceCursor: null,
          artifactCursor: null,
        });
        setAuditorAttemptHistory({
          activityCursor: [],
          evidenceCursor: [],
          artifactCursor: [],
        });
      }
    } catch (detailError) {
      setAuditorAttempt(null);
      setAuditorDetailError(
        hubServerMessage(detailError?.response?.data?.error?.message ||
        hubMessage("The read-only Hub attempt evidence could not be loaded."), hubMessage("The read-only Hub attempt evidence could not be loaded."))
      );
    } finally {
      setAuditorDetailLoading(false);
    }
  };

  const changeAuditorAttemptPage = async (stream, direction) => {
    const streamConfig = {
      activityAttempts: ['activityCursor', 'activityAttempts'],
      evidenceEvents: ['evidenceCursor', 'evidenceEvents'],
      artifacts: ['artifactCursor', 'artifacts'],
    };
    const [cursorKey, pageKey] = streamConfig[stream];
    const history = auditorAttemptHistory[cursorKey];
    const nextCursor = direction === 'next'
      ? auditorAttempt?.pageInfo?.[pageKey]?.nextCursor
      : history.at(-1) || null;
    if (direction === 'next' && !nextCursor) return;

    const nextCursors = { ...auditorAttemptCursors, [cursorKey]: nextCursor };
    await loadAuditorAttempt(auditorAttemptId, nextCursors, false);
    setAuditorAttemptCursors(nextCursors);
    setAuditorAttemptHistory((current) => ({
      ...current,
      [cursorKey]: direction === 'next'
        ? [...current[cursorKey], auditorAttemptCursors[cursorKey]]
        : current[cursorKey].slice(0, -1),
    }));
  };

  // The lesson itself shows the saved state, so this is announced without adding a banner.
  function announceSaved(activity) {
    setNotice({...hubMessage('{0} progress was saved.', [hubText(activity.title, activity.displayTranslation?.es)]), announceOnly: true});
  }

  const handleCompleteActivity = async (activity, activityState = {}) => {
    setBusyActivityId(activity.id);
    setNotice('');
    const idempotencyKey = pendingCompletionKeys.current.get(activity.id) || crypto.randomUUID();
    pendingCompletionKeys.current.set(activity.id, idempotencyKey);
    const isBalanceLab = activity.type === 'focused_practice' && activity.content?.surface === 'balance';
    try {
      if (['account_id_lab','account_creation','reset_current_account','exception_decision','mixed_practice'].includes(activity.content?.executionKind) && activityState.serverCompleted) {
        // The dedicated command already committed server-verified completion.
      } else if (isBalanceLab) {
        await submitHubRefreshBalance(activity.id, {
          ...activityState,
          idempotencyKey,
        });
      } else if (activity.type === 'focused_practice' && activity.content?.surface === 'add_credits') {
        const settle = activityState.action === 'CANCELLED'
          ? cancelHubAddCreditsPractice
          : approveHubAddCreditsPractice;
        await settle(activity.id, {
          ...activityState,
          idempotencyKey,
        });
      } else if (activity.type === 'focused_practice' && activity.content?.surface === 'withdraw_credits') {
        const settle = activityState.action === 'CANCELLED'
          ? cancelHubWithdrawCreditsPractice
          : approveHubWithdrawCreditsPractice;
        await settle(activity.id, { ...activityState, idempotencyKey });
      } else {
        await completeHubActivity(activity.id, {
          state: activity.type === 'acknowledgement'
            ? { acknowledged: true, ...activityState }
            : activityState,
          idempotencyKey,
        });
      }
      const savedPaths=await loadPath();
      const savedActivity=savedPaths.flatMap(path=>path.modules.flatMap(module=>module.activities)).find(item=>item.id===activity.id);
      if (isBalanceLab && !savedActivity?.completed) return false;
      pendingCompletionKeys.current.delete(activity.id);
      announceSaved(savedActivity || activity);
      return true;
    } catch (completionError) {
      if (isBalanceLab && completionError.response?.data?.error?.code === 'HUB_BALANCE_OBSERVATION_MISMATCH') {
        pendingCompletionKeys.current.delete(activity.id);
        return null;
      }
      setNotice(
        hubServerMessage(completionError?.response?.data?.error?.message ||
        completionError?.response?.data?.message ||
        hubMessage("Progress could not be saved. Retry will safely reuse the same request."), hubMessage("Progress could not be saved. Retry will safely reuse the same request."))
      );
      return false;
    } finally {
      setBusyActivityId(null);
    }
  };

  async function reloadActivityProgress(activity) {
    try {
      const savedPaths = await loadPath();
      const savedActivity = savedPaths.flatMap(path => path.modules.flatMap(module => module.activities)).find(item => item.id === activity.id);
      if (!savedActivity?.completed) return false;
      pendingCompletionKeys.current.delete(activity.id);
      announceSaved(savedActivity);
      return true;
    } catch {
      return false;
    }
  }

  const handleLogin = async (event) => {
    event.preventDefault();
    setSigningIn(true);
    setLoginStatus('');
    try {
      await loginHub(username, password);
      window.location.reload();
    } catch (loginError) {
      setLoginStatus(hubServerMessage(loginError?.response?.data?.error?.message || hubMessage("The username or password is incorrect."), hubMessage("The username or password is incorrect.")));
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    if(!await confirmLeave())return;
    coachingSession.clear();
    await logoutHub().catch(() => {});
    window.location.assign('/hub');
  };

  async function searchDirectory(search, append=false){
    setSnapshotBusy(true);setTrainerUnavailable('');
    try{const response=await getHubTrainerLearners({search,cursor:append?directoryPage?.nextCursor:undefined});
      setTrainerLearners(current=>append?[...new Map([...(current||[]),...response.data.postulantes].map(row=>[row.id,row])).values()]:response.data.postulantes);
      setDirectoryPage(response.data.page);setDirectorySearch(search);setSnapshotUpdatedAt(new Date().toISOString());
    }catch{setTrainerUnavailable('The directory could not be loaded. Try again.');}finally{setSnapshotBusy(false);}
  }
  if (context?.identity?.mustChangePassword) return <main className="hub-state-page hub-light-theme hub-auth-page" lang={locale}>
    <section className="hub-state-card">
      <div className="hub-auth-card-header"><span className="hub-brand-mark" aria-hidden="true">T</span><strong>{t('Trez Training Hub')}</strong><HubLanguageSwitch /></div>
      <h1>{t('Choose your own password')}</h1>
      <p>{t('Replace your temporary password before opening training. Use at least 8 characters.')}</p>
      <HubPasswordPanel required />
      <button type="button" className="work-button" onClick={async()=>{await logoutHub();window.location.reload();}}>{t('Sign out')}</button>
    </section>
  </main>;
  if (loading) {
    return (
      <main className="hub-state-page hub-light-theme" lang={locale} onInvalidCapture={localizeValidity} onInputCapture={clearValidity}>
        <div className="hub-state-card" role="status">
          <span className="hub-loader" aria-hidden="true" />
          <h1>{t("Loading assigned training")}</h1>
          <p>{t("The Hub is requesting identity and progress from the server.")}</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="hub-state-page hub-light-theme hub-auth-page" lang={locale} onInvalidCapture={localizeValidity} onInputCapture={clearValidity}>
        <div className="hub-state-card">
          <div className="hub-auth-card-header"><span className="hub-brand-mark" aria-hidden="true">T</span><strong>{t('Trez Training Hub')}</strong><HubLanguageSwitch /></div>
          <h1>{t(error.title)}</h1>
          <p>{t(hubServerMessage(error.message))}</p>
          {error.canSignIn && (
            <form className="hub-auth-form" onSubmit={handleLogin}>
              <label htmlFor="hub-sign-in-username">{t("Username")}</label>
              <input
                id="hub-sign-in-username"
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
              <label htmlFor="hub-sign-in-password">{t("Password")}</label>
              <input
                id="hub-sign-in-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button className="hub-primary-button" type="submit" disabled={signingIn}>
                {signingIn ? t("Signing in…") : t("Sign in")}
              </button>
              {loginStatus && <p role="status">{t(loginStatus)}</p>}
              <small>{t('Use the username supplied with your account.')}</small>
            </form>
          )}
          {error.canSignIn && <HubSignInRecovery username={username} />}
          {!error.canSignIn && <a className="hub-secondary-link" href="/simulator">{t("Return to Operator Simulator")}</a>}
        </div>
      </main>
    );
  }

  const identity = context.identity;
  const roleOptions=identityRoles(identity);
  const roles = [workspaceRole&&roleOptions.includes(workspaceRole)?workspaceRole:roleOptions.includes(POSTULANTE_ROLE)?POSTULANTE_ROLE:roleOptions.includes(ADMIN_ROLE)?ADMIN_ROLE:roleOptions[0]];
  const isTrainer = roles.includes(TRAINER_ROLE) && !roles.includes(POSTULANTE_ROLE);
  const isAdministrator = roles.includes(ADMIN_ROLE) && !roles.includes(POSTULANTE_ROLE);
  const isAuditor = roles.includes(RRHH_ROLE) && !roles.includes(POSTULANTE_ROLE);
  const canManagePostulantes = isTrainer || isAuditor;
  const isLearner = !canManagePostulantes && !isAdministrator;
  const staffLanguage = locale;
  const staffCopy = STAFF_VIEW_COPY.en;
  const activeWorkspaceRole = roles[0];
  const hasLearnerMode = roleOptions.includes(POSTULANTE_ROLE);
  const availableSections=isAdministrator?['people','policies','curriculum','assignments','media','system','profile']:isTrainer?['home','management','groups','curriculum','assign','assignments','media','evaluations','reports','simulator','simulator-statistics','simulator-settings','profile']:['home','reports','evaluations','coaching','groups','management','auditor-title','profile'];
  const detailMatch=/^detail\/([^/]+)(?:\/(overview|learning|evaluations|evidence|simulator|coaching|account))?(?:\?([^#]*))?$/.exec(staffSection);
  const studioCourseMatch=/^curriculum\/([0-9a-f-]{36})$/i.exec(staffSection);
  const sectionName=isTrainer?trainerSection(staffSection):staffSection;
  const simulatorView=isTrainer?simulatorRoute(staffSection):null;
  const activeSection=simulatorView?staffSection.split('/')[0]:studioCourseMatch&&(isAdministrator||isTrainer)?'curriculum':detailMatch&&canManagePostulantes?'detail':availableSections.includes(sectionName)?sectionName:isAdministrator?'curriculum':isTrainer?'home':'management';
  async function refreshSnapshot(){
    setSnapshotBusy(true);setTrainerUnavailable('');
    try{const response=await getHubTrainerLearners({search:directorySearch});setTrainerLearners(response.data.postulantes||response.data||[]);setDirectoryPage(response.data.page);setSnapshotUpdatedAt(new Date().toISOString());}
    catch{setTrainerUnavailable({unavailable:true});}finally{setSnapshotBusy(false);}
  }
  function chooseSection(event){
    const link=event.target.closest('a[data-section]');
    if(!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    const {section}=link.dataset;
    link.closest('details')?.removeAttribute('open');
    void navigation.current.request(`#hub-${section}`).then(moved=>{
      if(!moved)return;setMenuOpen(false);window.scrollTo(0,0);
      requestAnimationFrame(()=>{const heading=document.getElementById(`hub-${section}`)?.querySelector('h1, h2');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}});
    });
  }
  function openLearner(id,tab='overview'){
    const previous={hash:window.location.hash,scroll:window.scrollY,focus:document.activeElement};
    void navigation.current.request('#hub-detail/'+encodeURIComponent(id)+'/'+tab).then(moved=>{if(moved){setDirectoryReturn(previous);window.scrollTo(0,0);requestAnimationFrame(()=>{const heading=document.querySelector('.hub-learner-detail h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}});}});
  }
  // Trainer pages use ordinary links; this moves focus and scroll to the page that opens.
  function followHubLink(event){
    const link=event.target.closest('a[href^="#hub-"]');
    if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const hash=link.getAttribute('href');
    if(hash==='#hub-main-content')return;
    event.preventDefault();
    const nextLearner=/^#hub-detail\/([^/?]+)/.exec(hash)?.[1];
    if(nextLearner&&nextLearner===detailMatch?.[1]){void navigation.current.request(hash);return;}
    if(nextLearner)setDirectoryReturn({hash:window.location.hash||'#hub-home',scroll:window.scrollY,focus:link});
    void navigation.current.request(hash).then(moved=>{if(moved)focusPage();});
  }
  function focusPage(){
    setMenuOpen(false);window.scrollTo(0,0);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{const heading=[...document.querySelectorAll('.hub-main h1')].find(item=>item.getClientRects().length);if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}));
  }
  function returnToDirectory(){void navigation.current.request(directoryReturn.hash).then(moved=>{if(moved)requestAnimationFrame(()=>{directoryReturn.focus?.focus({preventScroll:true});window.scrollTo(0,directoryReturn.scroll);});});}
  return (
    <CoachingSessionContext.Provider value={{session:coachingSession,confirmLeave,navigationSupported}}>
    <HubLeaveDialog decision={leaveDecision} resolve={resolveLeave} saving={['saving','unknown'].includes(coachingDraft.status)}/>
    <div className={`hub-app-shell hub-light-theme${isTrainer ? ' hub-staff-console' : ''}`} lang={staffLanguage} onInvalidCapture={localizeValidity} onInputCapture={clearValidity}>
      <a className="hub-skip-link" href="#hub-main-content">{t("Skip to workspace")}</a>
      <header className="hub-topbar">
        <a className="hub-brand" href="/hub">
          <span className="hub-brand-mark" aria-hidden="true">{t("T")}</span>
          <span><strong>{t("Trez Training Hub")}</strong>{!isLearner&&!isTrainer&&<small>{t(staffCopy.brandSubtitle)}</small>}</span>
        </a>
        {isLearner&&<div className="hub-learner-nav-slot" ref={setLearnerNavigation}/>}
        <div className="hub-header-actions">
          {roleOptions.length>1&&<label>{t('Workspace')}<select disabled={assessmentOpen} value={activeWorkspaceRole} onChange={async event=>{
            const next=event.target.value;
            if(!await confirmLeave())return;
            setWorkspaceRole(next);
            window.location.hash=next===POSTULANTE_ROLE?'/home':next===RRHH_ROLE?'hub-management':next===TRAINER_ROLE?'hub-home':'hub-curriculum';
            if(next===RRHH_ROLE&&!trainerLearners)await refreshSnapshot();
            if(next===RRHH_ROLE&&!auditorOverview)await loadAuditorOverview();
            if(next===POSTULANTE_ROLE&&!paths.length)await loadPath().catch(()=>setNotice(hubMessage('Training is temporarily unavailable. Try again or contact your trainer.')));
          }}>{roleOptions.map(role=><option key={role} value={role}>{t(hasLearnerMode?(role===POSTULANTE_ROLE?'Learner View':'Studio Admin'):role)}</option>)}</select></label>}
          <details className="hub-profile-menu" onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}}>
            <summary><UserRound size={16} aria-hidden="true"/><span>{identity.displayName || identity.username || t('My account')}</span><ChevronDown size={14} aria-hidden="true"/></summary>
            <div className="hub-profile-options">
              <a className="hub-account-link" href={canManagePostulantes||isAdministrator?"#hub-profile":"#/account"} onClick={event=>event.currentTarget.closest('details')?.removeAttribute('open')}>{t("My account")}</a>
              <HubLanguageSwitch onChange={event=>{const menu=event.currentTarget.closest('details');menu?.removeAttribute('open');menu?.querySelector('summary')?.focus();}}/>
              <button type="button" onClick={handleLogout}>{t(staffCopy.signOut)}</button>
            </div>
          </details>
        </div>
      </header>

      <div className={(isAdministrator||canManagePostulantes)?'hub-workspace-layout':'hub-learner-workspace'}>
      {(isAdministrator||canManagePostulantes)&&<aside className={`hub-sidebar${menuOpen?' hub-menu-open':''}${isTrainer?' hub-trainer-menu':''}`} aria-label={t("Workspace navigation")}>
        <button type="button" className="hub-menu-toggle work-button" aria-expanded={menuOpen} aria-controls="hub-tools" onClick={()=>setMenuOpen(value=>!value)}><Menu size={18} aria-hidden="true" />{t("Workspace menu")}</button>{!isTrainer&&<p className="hub-sidebar-label">{t("WORKSPACE")}</p>}
        <nav id="hub-tools" aria-label={t("Hub tools")} onClick={isTrainer?followHubLink:chooseSection}>
          {isTrainer&&trainerPages.map(page=>{
            const Icon=workspaceIcons[page.id];
            return <a key={page.id} href={`#hub-${page.id}`} aria-current={page.sections.includes(activeSection)?'page':undefined}><Icon size={17} aria-hidden="true" />{t(page.label)}</a>;
          })}
          {!isTrainer&&[
            ...(isAdministrator?[['Build & Deploy',[['curriculum','Courses'],['assignments','Assignments'],['media','Assets']]]]:[]),
            ['Organization',isAdministrator?[['people','Team & Roles']]:[['management','Team & Roles'],['groups','Cohorts & dates']]],
            ...(!isAdministrator?[['Training operations',[['home','Workspace overview'],['coaching','Coaching'],['evaluations','Evaluations'],['reports','Reports'],['auditor-title','RRHH audit']]]]:[]),
          ].map(([group,links])=><div className="hub-nav-group" key={group}><p>{t(group)}</p>{links.map(([section,label])=>{
            const Icon=workspaceIcons[section];
            return <a key={section} href={`#hub-${section}`} aria-current={activeSection===section?'page':undefined} data-section={section}><Icon size={17} aria-hidden="true" />{t(label)}</a>;
          })}</div>)}
          {isAdministrator&&<details className="hub-system-menu">
            <summary><Settings2 size={17} aria-hidden="true"/>{t('System settings')}</summary>
            {[['system','System status'],['policies','Account policies'],['profile','Password & security']].map(([section,label])=><a key={section} href={`#hub-${section}`} aria-current={activeSection===section?'page':undefined} data-section={section}>{t(label)}</a>)}
          </details>}
        </nav>
      </aside>}
      <main className="hub-main" id="hub-main-content" tabIndex={-1} onClick={isTrainer?followHubLink:undefined}>
        {isAuditor&&activeSection==='home'&&<div className="hub-workspace-intro"><h1>{t("Your training workspace")}</h1></div>}


        {notice && <p className={notice.announceOnly?'sr-only':'hub-page-notice'} role="status">{t(notice)}</p>}
        {locale==='es'&&contentTranslationUnavailable&&<p className="hub-inline-notice" role="status">{t('Some content may appear in its source language because translations could not be loaded. Your saved actions are unaffected. Refresh the affected view to retry.')}</p>}
        {locale==='es'&&roles.includes(POSTULANTE_ROLE)&&contentTranslationIssues?.learning&&!assessmentOpen&&<button type="button" className="hub-secondary-button" disabled={translationReloading} onClick={refreshContentTranslations}>{t('Refresh content translations')}</button>}
        {isAuditor&&<HubWorkspacePanel id="hub-home" active={activeSection==='home'} className="hub-section-anchor"><HubStaffHome onOpenLearner={openLearner} learners={trainerLearners} updatedAt={snapshotUpdatedAt} busy={snapshotBusy} unavailable={Boolean(trainerUnavailable)} onRefresh={refreshSnapshot}/></HubWorkspacePanel>}

        {isAdministrator && <HubWorkspacePanel id="hub-people" active={activeSection==='people'} className="hub-section-anchor">{activeSection==='people' && <><HubAdminAccounts currentUsername={identity.username} recoveryAvailable={context.recoveryAvailable} />{context.recoveryAvailable&&<HubTrainerSupport/>}</>}</HubWorkspacePanel>}
        {isAdministrator && <HubWorkspacePanel id="hub-policies" active={activeSection==='policies'} className="hub-section-anchor"><HubPolicyStudio locale={staffLanguage} /></HubWorkspacePanel>}
        {isAdministrator && <HubWorkspacePanel id="hub-curriculum" active={activeSection==='curriculum'} className="hub-section-anchor"><h1>{t('Courses')}</h1><HubStudioCourses active={activeSection==='curriculum'} canEditLegacy routeCourseId={studioCourseMatch?.[1]} onNavigateCourse={openStudioCourse} /></HubWorkspacePanel>}
        {isAdministrator&&<HubWorkspacePanel id="hub-assignments" active={activeSection==='assignments'} className="hub-section-anchor">{activeSection==='assignments'&&<HubStudioAssignments />}</HubWorkspacePanel>}
        {isAdministrator&&<HubWorkspacePanel id="hub-media" active={activeSection==='media'} className="hub-section-anchor"><HubMediaLibrary canEdit/></HubWorkspacePanel>}
        {isAuditor && activeSection==='home' && directoryPage && <div className="hub-inline-notice"><p>{t("Loaded {0} of {1} matching learners.",[trainerLearners?.length||0,directoryPage.total])}</p>{directoryPage.nextCursor&&<button type="button" disabled={snapshotBusy} onClick={()=>searchDirectory(directorySearch,true)}>{t("Load more")}</button>}</div>}
        {isAuditor && <HubWorkspacePanel id="hub-coaching" active={activeSection==='coaching'} className="hub-section-anchor"><HubCoachingWorkspace onOpenLearner={openLearner} canEdit={false} locale={staffLanguage} /></HubWorkspacePanel>}
        {isAuditor&&<HubWorkspacePanel id="hub-groups" active={activeSection==='groups'} className="hub-section-anchor"><HubCohorts canManage locale={staffLanguage}/></HubWorkspacePanel>}

        {isTrainer&&<HubTrainerPanels section={activeSection} staffSection={staffSection} detail={activeSection==='detail'?detailMatch:null} context={context}
          studioCourseId={studioCourseMatch?.[1]} onNavigateCourse={openStudioCourse} backHash={directoryReturn.hash} onBack={returnToDirectory}
          onDeactivated={()=>{setNotice(hubMessage('Postulante deactivated.'));void navigation.current.request('#hub-management');}}/>}

        {isAuditor && <HubWorkspacePanel id="hub-management" active={['management','evaluations','reports'].includes(activeSection)} className="hub-section-anchor"><HubAssessmentManagement section={activeSection==='evaluations'?'evaluations':activeSection==='reports'?'reports':'people'} onOpenLearner={openLearner} canResetPasswords={context.recoveryAvailable} allowNewHire={context.studioAvailable} /></HubWorkspacePanel>}

        {isTrainer&&<HubWorkspacePanel id={simulatorView?`hub-${activeSection}`:undefined} active={Boolean(simulatorView)} className="hub-section-anchor">
          <section className="hub-trainer-page"><HubTrainerHeader title={t('Simulator')}>{t('Free practice sessions. They never change checkpoint results.')}</HubTrainerHeader>
          <HubTabs tabs={simulatorTabs} current={activeSection} label={t('Simulator')}/></section>
          <Suspense fallback={<p role="status">{t('Loading…')}</p>}><SimulatorConsole route={simulatorView||{section:'trainees',sessionId:null}} onNavigate={openSimulator}/></Suspense>
        </HubWorkspacePanel>}

        {isAuditor&&activeSection==='detail'&&<HubLearnerDetail key={detailMatch[1]} learnerId={detailMatch[1]} tab={detailMatch[2]||'overview'} query={detailMatch[3]||''} canResetPassword={context.recoveryAvailable} onBack={returnToDirectory}/>}
        {isAdministrator&&<HubWorkspacePanel active={activeSection==='system'}><HubSystemStatus/></HubWorkspacePanel>}
        {isAuditor && (
          <section hidden={activeSection!=='auditor-title'} className="hub-trainer-section" aria-labelledby="hub-auditor-title">
            <p className="hub-eyebrow">{t(staffCopy.auditorView)}</p>
            <h2 id="hub-auditor-title">{t("RRHH reporting")}</h2>
            <HubAuditorOverview
              overview={auditorOverview}
              report={auditorReport}
              learningRecord={auditorLearningRecord}
              attempt={auditorAttempt}
              reportLoading={auditorDetailLoading}
              reportError={auditorDetailError}
              traineeCanGoBack={auditorOverviewHistory.postulanteCursor.length > 0}
              sessionCanGoBack={auditorOverviewHistory.sessionCursor.length > 0}
              onTraineePrevious={() => changeAuditorOverviewPage('postulantes', 'previous')}
              onTraineeNext={() => changeAuditorOverviewPage('postulantes', 'next')}
              onSessionPrevious={() => changeAuditorOverviewPage('sessions', 'previous')}
              onSessionNext={() => changeAuditorOverviewPage('sessions', 'next')}
              onSelectSession={loadAuditorSessionReport}
              onSelectTrainee={loadAuditorLearningRecord}
              onSelectAttempt={loadAuditorAttempt}
              learningHistory={auditorLearningHistory}
              reportHistory={auditorReportHistory}
              onLearningPrevious={(stream) => changeAuditorLearningPage(stream, 'previous')}
              onLearningNext={(stream) => changeAuditorLearningPage(stream, 'next')}
              onReportPrevious={(stream) => changeAuditorReportPage(stream, 'previous')}
              onReportNext={(stream) => changeAuditorReportPage(stream, 'next')}
              attemptHistory={auditorAttemptHistory}
              onAttemptPrevious={(stream) => changeAuditorAttemptPage(stream, 'previous')}
              onAttemptNext={(stream) => changeAuditorAttemptPage(stream, 'next')}
            />
          </section>
        )}

        {isLearner && <HubLearnerWorkspace navigationSlot={learnerNavigation} paths={paths} busyActivityId={busyActivityId} onCompleteActivity={handleCompleteActivity} onReloadProgress={reloadActivityProgress} onRefreshProgress={loadPath} assessmentOpen={assessmentOpen} onActiveChange={setAssessmentOpen}/>}

        {(isTrainer || isAuditor || isAdministrator) && <HubWorkspacePanel id="hub-profile" active={activeSection==='profile'} className="hub-section-anchor">
          <div className="hub-profile-grid">
            {isAdministrator && <HubAdministratorConfiguration onSaved={displayName=>setContext(current=>({...current,identity:{...current.identity,displayName}}))} />}
            <HubPasswordPanel />
          </div>
        </HubWorkspacePanel>}
      </main>
      </div>
      {!isLearner&&!isTrainer&&<footer className="hub-footer">
        <span>{t(staffCopy.footerStatus)}</span>
        {hasLearnerMode&&<a href="/simulator">{t(staffCopy.simulatorLink)}</a>}
      </footer>}
    </div>
    </CoachingSessionContext.Provider>
  );
}
