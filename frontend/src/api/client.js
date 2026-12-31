import axios from 'axios'

const api = axios.create({
  // Production cookies must stay on the frontend origin. Vercel proxies /api.
  baseURL: import.meta.env.PROD ? '/api' : `${import.meta.env.VITE_API_URL || ''}/api`,
  withCredentials: true,
})

api.interceptors.response.use(response=>{
  const translations=response.config.url?.startsWith('/hub/')&&response.data?.displayTranslations?.es;
  if(translations&&typeof translations==='object')window.dispatchEvent(new CustomEvent('trez-hub-translations',{detail:translations}));
  const status=response.config.url?.startsWith('/hub/')&&response.data?.displayTranslationStatus;
  if(['ready','unavailable'].includes(status)){
    const path=response.config.url;const scope=path.includes('/learning-path')?'learning':path.includes('/runtime')?'runtime':path.includes('/evidence')?'evidence':'bank';
    window.dispatchEvent(new CustomEvent('trez-hub-translation-status',{detail:{scope,unavailable:status==='unavailable'}}));
  }
  return response;
}, error => {
  if(error.config?.url?.startsWith('/hub/') && !error.config.url.startsWith('/hub/auth/') && [401,403].includes(error.response?.status)) {
    window.dispatchEvent(new CustomEvent('trez-hub-access-lost',{detail:{status:error.response.status}}));
  }
  return Promise.reject(error);
});

let hubCsrfToken = null;

export const getHubCsrf = async () => {
  const response = await api.get('/hub/auth/csrf');
  hubCsrfToken = response.data.csrfToken;
  return response;
};

const withHubCsrf = async () => {
  if (!hubCsrfToken) await getHubCsrf();
  return { headers: { 'x-trez-csrf': hubCsrfToken } };
};
api.interceptors.request.use(async request=>{
  if((import.meta.env.PROD||import.meta.env.VITE_TREZ_AUTH_REQUIRED==='true')&&['post','put','patch','delete'].includes(request.method)&&!request.headers?.['x-trez-csrf']){
    const config=await withHubCsrf();Object.assign(request.headers,config.headers);
  }
  return request;
});

export const loginHub = async (username, password) => {
  const submit = async () => {
    const { data } = await getHubCsrf();
    return api.post('/hub/auth/login', { username, password }, {
      headers: { 'x-trez-csrf': data.csrfToken },
    });
  };
  try {
    return await submit();
  } catch (error) {
    if (error.response?.status !== 403 || error.response.data?.error?.code !== 'HUB_CSRF_REJECTED') throw error;
    // CSRF middleware rejects the request before the authentication handler runs.
    return submit();
  }
};

export const setHubCohortSupport = async (trainer, cohort, enabled) => api.put(`/hub/admin/trainers/${encodeURIComponent(trainer)}/cohorts/${encodeURIComponent(cohort)}/support`, { enabled }, await withHubCsrf());
export const setHubLearnerSupport = async (trainer, learner, enabled) => api.request({ method: enabled ? 'put' : 'delete', url: `/hub/admin/trainers/${encodeURIComponent(trainer)}/postulantes/${encodeURIComponent(learner)}`, ...(await withHubCsrf()) });
export const getHubStudioCourses = () => api.get('/hub/studio/courses');
export const getHubStudioCourse = id => api.get(`/hub/studio/courses/${encodeURIComponent(id)}`);
export const getHubStudioAudience = (search = '', selected = '') => api.get('/hub/studio/audience', { params: { search, selected } });
export const previewHubStudioAudience = async audience => api.post('/hub/studio/audience/preview', audience, await withHubCsrf());
export const getHubStudioAssignments = cursor => api.get('/hub/studio/assignments', { params: { cursor } });
export const getHubStudioLearning = locale => api.get('/hub/studio/learning', { params: { locale } });
export const getHubStudioLesson = (releaseId, locale) => api.get(`/hub/studio/learning/${encodeURIComponent(releaseId)}`, { params: { locale } });
export const runHubStudioCommand = async (id, body) =>
  api.post(`/hub/studio/courses/${encodeURIComponent(id)}`, body, await withHubCsrf());
export const runHubStudioLearning = async (id, body) =>
  api.post(`/hub/studio/learning/${encodeURIComponent(id)}`, body, await withHubCsrf());

export const getHubRecoveryStatus = () => api.get('/hub/auth/recovery-status');

export const recoverHubPassword = async (username, code, newPassword) =>
  api.post('/hub/auth/recover', { username, code, newPassword }, await withHubCsrf());

export const changeHubPassword = async (currentPassword, newPassword) =>
  api.post('/hub/auth/password', { currentPassword, newPassword }, await withHubCsrf());

// Selectors request every bounded page; directory screens pass filters for one page.
const directory = async (url, key, params, signal) => {
  if(params) return api.get(url,{params, signal});
  const first = await api.get(url); const rows = [...(first.data[key] || [])];
  let cursor = first.data.page?.nextCursor; const seen = new Set();
  while(cursor){
    if(seen.has(cursor) || seen.size >= 2000) throw new Error('Directory pagination did not complete.');
    seen.add(cursor); const next=await api.get(url,{params:{cursor}});
    rows.push(...(next.data[key]||[]));cursor=next.data.page?.nextCursor;
  }
  return {...first,data:{...first.data,[key]:[...new Map(rows.map(row=>[row.id,row])).values()],page:{...first.data.page,nextCursor:null}}};
};
export const getHubAdminAccounts = (params, signal) => directory('/hub/admin/accounts','accounts',params,signal);

export const getHubAdministratorProfile = () => api.get('/hub/admin/profile');
export const updateHubAdministratorProfile = async (payload) =>
  api.patch('/hub/admin/profile', payload, await withHubCsrf());

export const createHubAccount = async (payload) =>
  api.post('/hub/admin/accounts', payload, await withHubCsrf());

export const resetHubAccountPassword = async (identityId) =>
  api.post(`/hub/admin/identities/${identityId}/password-reset`, {}, await withHubCsrf());

export const logoutHub = async () => {
  const response = await api.post('/hub/auth/logout', {}, await withHubCsrf());
  hubCsrfToken = null;
  localStorage.removeItem('casino_trainer_session');
  localStorage.removeItem('token');
  return response;
};

export const getHubContext = async () => {
  return api.get('/hub/context');
};

export const getHubWorkspaceCatalog = () => api.get('/hub/workspace/catalog');
export const getHubInstructionVersions = (id) => api.get(`/hub/workspace/activities/${id}/versions`);
export const createHubInstructionTranslation = async (id,body) => api.post(`/hub/workspace/activities/${id}/translations`,body,await withHubCsrf());
export const getHubTrainingAssignments = ({learnerId, cursor} = {}) => api.get('/hub/training-assignments', {params: {learnerId, cursor}});
export const commandHubTrainingAssignment = async (id, command, body) => api.post(id ? `/hub/training-assignments/${id}/${command}` : '/hub/training-assignments', body, await withHubCsrf());
export const createHubInstruction = async (id,body) => api.post(`/hub/workspace/activities/${id}/versions`,body,await withHubCsrf());
export const submitHubContentVersion = async (id) => api.post(`/hub/admin/content-versions/${id}/submit`,{},await withHubCsrf());
export const reviewHubContentVersion = async (id,body) => api.post(`/hub/admin/content-versions/${id}/review`,body,await withHubCsrf());
export const getHubCoachingNotes = (id,cursor) => api.get(`/hub/workspace/postulantes/${id}/notes`,{params:cursor?{cursor}:{}});
export const getHubCoachingEvidence = (id) => api.get(`/hub/workspace/postulantes/${id}/evidence`);
export const saveHubCoachingNote = async (id,body) => api.post(`/hub/workspace/postulantes/${id}/notes`,body,await withHubCsrf());
export const getHubCoachingRetention=(id,cursor)=>api.get(`/hub/workspace/postulantes/${id}/retention`,{params:cursor?{cursor}:{}});
export const getHubFormalRetention=id=>api.get(`/hub/assessment/attempts/${id}/retention`);
export const changeHubFormalRetention=async(id,body)=>api.post(`/hub/assessment/attempts/${id}/retention`,body,await withHubCsrf());
export const changeHubCoachingRetention=async(id,body)=>api.post(`/hub/workspace/postulantes/${id}/retention`,body,await withHubCsrf());
export const commandHubAccountPractice = async (id,command,body) => api.post(`/hub/activities/${id}/account-practice/${command}`,body,await withHubCsrf());
export const commandHubCredentialPractice = async (id,command,body) => api.post(`/hub/activities/${id}/credential-practice/${command}`,body,await withHubCsrf());
export const commandHubExceptionPractice = async (id,command,body) => api.post(`/hub/activities/${id}/exception-practice/${command}`,body,await withHubCsrf());
export const getHubAccountPolicies=()=>api.get('/hub/workspace/account-policies');
export const proposeHubAccountPolicy=async(body)=>api.post('/hub/workspace/account-policies/proposals',body,await withHubCsrf());
export const reviewHubAccountPolicy=async(id,body)=>api.post(`/hub/workspace/account-policies/proposals/${id}/review`,body,await withHubCsrf());
export const commandHubEvaluation=async(id,command,body)=>api.post(`/hub/scored-evaluations/attempts/${id}/runtime/${command}`,body,await withHubCsrf());
export const getHubMixedPractice=async(id)=>api.get(`/hub/activities/${id}/mixed-practice`);
export const commandHubMixedPractice=async(id,command,body)=>api.post(`/hub/activities/${id}/mixed-practice/${command}`,body,await withHubCsrf());
export const getHubMediaLibrary=async()=>api.get('/hub/media');
export const beginHubMediaUpload=async(body)=>api.post('/hub/media/uploads',body,await withHubCsrf());
export const transitionHubMedia=async(id,command,body)=>api.post(`/hub/media/${id}/${command}`,body,await withHubCsrf());
export const getHubMediaAccess=async(id)=>api.get(`/hub/media/${id}/access`);
export const getHubCohorts=(cursor)=>api.get('/hub/cohorts',{params:cursor?{cursor}:{}});
export const saveHubCohort=async(id,body)=>api.post(id?`/hub/cohorts/${id}`:'/hub/cohorts',body,await withHubCsrf());

export const getHubLearningPath = async () => {
  return api.get('/hub/learning-path');
};

export const getHubLearningResume = locale => api.get('/hub/learning-resume', {params: {locale}, timeout: 3500});
export const saveHubLearningResume = async pointer => api.put('/hub/learning-resume', pointer, {...await withHubCsrf(), timeout: 3500});

export const completeHubActivity = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/complete`, payload, await withHubCsrf());
};

export const startHubFocusedPractice = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/focused-practice/start`, payload, await withHubCsrf());
};

export const getHubFocusedPractice = async (activityId) => {
  return api.get(`/hub/activities/${activityId}/focused-practice`);
};

export const submitHubRefreshBalance = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/focused-practice/refresh-balance`, payload, await withHubCsrf());
};

export const startHubAddCreditsPractice = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/focused-practice/add-credits/start`, payload, await withHubCsrf());
};

export const getHubAddCreditsPractice = async (activityId) => {
  return api.get(`/hub/activities/${activityId}/focused-practice/add-credits`);
};

export const rechargeHubAddCreditsPractice = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/focused-practice/add-credits/recharge`, payload, await withHubCsrf());
};

export const approveHubAddCreditsPractice = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/focused-practice/add-credits/approve`, payload, await withHubCsrf());
};

export const cancelHubAddCreditsPractice = async (activityId, payload) => {
  return api.post(`/hub/activities/${activityId}/focused-practice/add-credits/cancel`, payload, await withHubCsrf());
};

export const startHubWithdrawCreditsPractice = async (activityId, payload) =>
  api.post(`/hub/activities/${activityId}/focused-practice/withdraw-credits/start`, payload, await withHubCsrf());

export const getHubWithdrawCreditsPractice = async (activityId) =>
  api.get(`/hub/activities/${activityId}/focused-practice/withdraw-credits`);

export const redeemHubWithdrawCreditsPractice = async (activityId, payload) =>
  api.post(`/hub/activities/${activityId}/focused-practice/withdraw-credits/redeem`, payload, await withHubCsrf());

export const approveHubWithdrawCreditsPractice = async (activityId, payload) =>
  api.post(`/hub/activities/${activityId}/focused-practice/withdraw-credits/approve`, payload, await withHubCsrf());

export const cancelHubWithdrawCreditsPractice = async (activityId, payload) =>
  api.post(`/hub/activities/${activityId}/focused-practice/withdraw-credits/cancel`, payload, await withHubCsrf());

export const getHubTrainerLearners = (params={}) => api.get('/hub/trainer/postulantes',{params:Object.fromEntries(Object.entries(params).filter(([,value])=>value!==''&&value!=null))});

export const getHubPostulanteAccounts = params => directory('/hub/staff/postulantes','postulantes',params);
export const createHubPostulante = async (payload) => api.post('/hub/staff/postulantes', payload, await withHubCsrf());
export const updateHubPostulante = async (identityId, payload) => api.patch(`/hub/staff/postulantes/${identityId}`, payload, await withHubCsrf());
export const deactivateHubPostulante = async (identityId) => api.post(`/hub/staff/postulantes/${identityId}/deactivate`, {}, await withHubCsrf());
export const resetHubPostulantePassword = async (identityId) =>
  api.post(`/hub/staff/postulantes/${encodeURIComponent(identityId)}/password-reset`, {}, await withHubCsrf());
export const getHubAssignableCourses = async () => api.get('/hub/staff/courses');
export const assignHubCourse = async (identityId, courseId) => api.post(`/hub/trainer/postulantes/${identityId}/enrolments`, { courseId }, await withHubCsrf());
export const getHubAssessmentSettings = async () => api.get('/hub/assessment/settings');
export const updateHubAssessmentSettings = async (payload) => api.put('/hub/assessment/settings', payload, await withHubCsrf());
const assessmentReportParams=params=>{
  const result={...params};
  for(const key of ['from','to'])if(/^\d{4}-\d{2}-\d{2}$/.test(result[key]||''))result[key]=new Date(`${result[key]}T${key==='to'?'23:59:59.999':'00:00:00.000'}`).toISOString();
  return result;
};
export const getHubAssessmentReport = async (params = {}) => api.get('/hub/assessment/report', { params:assessmentReportParams(params) });
export const getHubAssessmentCsv=async(params={})=>api.get('/hub/assessment/report.csv',{params:assessmentReportParams(params),responseType:'blob'});
export const getHubScoredEvaluationPolicies = async () => api.get('/hub/assessment/evaluations');
export const publishHubEvaluationPolicy=async(id,payload)=>api.post(`/hub/assessment/evaluations/${id}/publish-version`,payload,await withHubCsrf());
export const getHubTheoryQuestions=async()=>api.get('/hub/assessment/questions');
export const getHubFormalEvidence=async(id)=>api.get(`/hub/assessment/attempts/${id}/evidence`);
export const publishHubTheoryQuestion=async(payload)=>api.post('/hub/assessment/questions',payload,await withHubCsrf());
export const updateHubScoredEvaluationPolicy = async (evaluationId, payload) => api.put(`/hub/assessment/evaluations/${evaluationId}`, payload, await withHubCsrf());
export const reopenHubScoredEvaluation = async (evaluationId, postulanteIdentityId, reason) => api.post(`/hub/assessment/evaluations/${evaluationId}/postulantes/${postulanteIdentityId}/reopen`, { reason }, await withHubCsrf());
export const getMyHubScoredEvaluations = async () => api.get('/hub/scored-evaluations');
export const startHubScoredEvaluationAttempt = async (evaluationId, idempotencyKey) => api.post(`/hub/scored-evaluations/${evaluationId}/attempts`, { idempotencyKey }, await withHubCsrf());
export const submitHubScoredEvaluationAttempt = async (attemptId) => api.post(`/hub/scored-evaluations/attempts/${attemptId}/submit`, {}, await withHubCsrf());

export const getHubAuditorOverview = async ({
  limit = 50,
  postulanteCursor,
  sessionCursor,
} = {}) => {
  return api.get('/hub/rrhh/overview', {
    params: {
      limit,
      ...(postulanteCursor ? { postulanteCursor } : {}),
      ...(sessionCursor ? { sessionCursor } : {}),
    },
  });
};

export const getHubAuditorTraineeLearningRecords = async (identityId, {
  limit = 50,
  moduleCursor,
  attemptCursor,
} = {}) => {
  return api.get(`/hub/rrhh/postulantes/${identityId}/learning-records`, {
    params: {
      limit,
      ...(moduleCursor ? { moduleCursor } : {}),
      ...(attemptCursor ? { attemptCursor } : {}),
    },
  });
};

export const getHubAuditorSimulatorSession = async (sessionId, {
  limit = 50,
  operationCursor,
  actionCursor,
} = {}) => {
  return api.get(`/hub/rrhh/simulator-sessions/${sessionId}`, {
    params: {
      limit,
      ...(operationCursor ? { operationCursor } : {}),
      ...(actionCursor ? { actionCursor } : {}),
    },
  });
};

export const getHubAuditorAttempt = async (attemptId, {
  limit = 50,
  activityCursor,
  evidenceCursor,
  artifactCursor,
} = {}) => {
  return api.get(`/hub/rrhh/hub-attempts/${attemptId}`, {
    params: {
      limit,
      ...(activityCursor ? { activityCursor } : {}),
      ...(evidenceCursor ? { evidenceCursor } : {}),
      ...(artifactCursor ? { artifactCursor } : {}),
    },
  });
};

export const getOperations = async (sessionId) => {
  return api.get(`/operations/${sessionId}`);
};

export const processOperation = async (
  operationId,
  payload
) => {
  return api.post(
    `/operations/${operationId}/process`,
    payload
  );
};

export const getCustomers = async (
  sessionId,
  query = ''
) => {
  return api.get(
    `/customers/${sessionId}`,
    {
      params: { q: query }
    }
  );
};

export const getCustomerHistory = async (
  sessionId,
  customerId
) => {
  return api.get(
    `/customers/${sessionId}/${customerId}/history`
  );
};

export const searchGameAccounts = async (
  sessionId,
  game,
  query = ''
) => {
  return api.get(
    `/games/${sessionId}/${game}/accounts`,
    {
      params: { q: query }
    }
  );
};

export const getGameWallet = async (
  sessionId,
  game
) => {
  return api.get(
    `/games/${sessionId}/${game}/wallet`
  );
};

export const rechargeGameAccount = async (
  accountId,
  amount,
  note
) => {
  const payload = { amount };
  if (String(note || '').trim()) payload.note = note;
  return api.post(
    `/games/accounts/${accountId}/recharge`,
    payload
  );
};

export const redeemGameAccount = async (
  accountId,
  amount,
  note
) => {
  const payload = { amount };
  if (String(note || '').trim()) payload.note = note;
  return api.post(
    `/games/accounts/${accountId}/redeem`,
    payload
  );
};

export const resetGamePassword = async (
  accountId,
  newPassword
) => {
  return api.post(
    `/games/accounts/${accountId}/reset-password`,
    { newPassword }
  );
};

export const createGameAccount = async (
  sessionId,
  game,
  payload
) => {
  return api.post(
    `/games/${sessionId}/${game}/accounts`,
    payload
  );
};

export const deleteSession = async (sessionId) => {
  return api.delete(`/trainer/sessions/${sessionId}`);
};

export const submitSessionForEvaluation = async (sessionId) => {
  return api.post(`/trainer/sessions/${sessionId}/submit`);
};

export const submitSession = async (sessionId) => {
  return api.post(`/sessions/${sessionId}/submit`);
};

export const getSessionById = async (sessionId) => {
  return api.get(`/sessions/${sessionId}`);
};

export const getGameAccountHistory = async (
  sessionId,
  customerId,
  game
) => {
  return api.get(
    `/games/${sessionId}/customers/${customerId}/history`,
    {
      params: { game }
    }
  );
};

export const logTraineeAction = async (
  sessionId,
  actionType,
  details = {}
) => {
  return api.post(
    `/trainer/sessions/${sessionId}/log-action`,
    { actionType, details }
  );
};

export const getSessionAuditLog = async (
  sessionId
) => {
  return api.get(
    `/trainer/sessions/${sessionId}/audit-log`
  );
};

export const getOperationTimeStats = async () => {
  return api.get(
    '/trainer/operation-time-stats'
  );
};

export const setSessionTimeLimit = async (
  sessionId,
  minutes
) => {
  return api.post(
    `/trainer/sessions/${sessionId}/time-limit`,
    { minutes }
  );
};

export const getTrainerLearnerSessions = learnerId => api.get('/trainer/sessions', { params: { learnerId } });

export const getSimulatorSettings = async () => {
  return api.get('/trainer/settings');
};

export const updateSimulatorSettings = async (settings) => {
  return api.post('/trainer/settings', settings);
};

export default api;

export const getHubTrainerLearner=id=>api.get(`/hub/trainer/postulantes/${encodeURIComponent(id)}`);
export const getHubRuntimeMetrics=()=>api.get('/hub/admin/runtime-metrics');
