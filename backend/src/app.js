import express from 'express';
import cors from 'cors';
import {httpSecurity, createLoginLimiter} from './httpSecurity.js';
import {createReadiness} from './readiness.js';
import {createHubDirectory} from './hub/hubDirectory.js';

import './config/loadEnv.js';

import sessionRoutes from './routes/sessionRoutes.js';
import operationRoutes from './routes/operationRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import gameRoutes from './routes/gameRoutes.js';
import trainerRoutes from './routes/trainerRoutes.js';
import { createHubRouter } from './routes/hubRoutes.js';
import { createHubAuthRouter } from './routes/hubAuthRoutes.js';
import {
  createUnconfiguredHubIdentityVerifier
} from './identity/unconfiguredHubIdentityVerifier.js';
import { createSupabaseHubIdentityVerifier } from './identity/supabaseHubIdentityVerifier.js';
import {
  createSupabaseHubRepository
} from './hub/supabaseHubRepository.js';
import { createAssignedTrainerVisibilityResolver } from './hub/assignedTrainerVisibilityResolver.js';
import { createHubAdministrationService } from './hub/hubAdministrationService.js';
import { createSupabaseHubAuditorRepository } from './hub/supabaseHubAuditorRepository.js';
import { createHubAuditorService } from './hub/hubAuditorService.js';
import { createHubAssessmentService } from './hub/hubAssessmentService.js';
import { createSupabaseHubFocusedPracticeRepository } from './hub/supabaseHubFocusedPracticeRepository.js';
import { createHubCsrfProtection } from './auth/hubCsrf.js';
import { createHubAccountService } from './auth/hubAccountService.js';
import { createHubRecoveryService } from './auth/hubRecoveryService.js';
import { getHubAuthConfig } from './config/hubAuthConfig.js';
import { createSupabaseAuthClient, supabase } from './config/supabase.js';
import { HubError } from './hub/HubError.js';
import { createHubWorkspaceService } from './hub/hubWorkspaceService.js';
import { createHubAccountPracticeService } from './hub/hubAccountPracticeService.js';
import { createSimulatorAccess } from './auth/simulatorAccess.js';
import { createHubEvaluationRuntimeService } from './hub/hubEvaluationRuntimeService.js';
import {createHubMediaService} from './hub/hubMediaService.js';
import {createHubCohortService} from './hub/hubCohortService.js';
import {createHubTrainingAssignmentService} from './hub/hubTrainingAssignmentService.js';
import {createHubContentTranslationService} from './hub/hubContentTranslationService.js';
import {createHubStudioService} from './hub/hubStudioService.js';
import { buildSessionReport } from './engine/SessionEngine.js';
import { getSessionActionLog } from './engine/AuditLogger.js';

function unavailableAccountService() {
  const unavailable = async () => {
    throw new HubError(503, 'HUB_IDENTITY_PROVIDER_UNAVAILABLE', 'Trez Training Hub authentication is not configured.');
  };
  return Object.freeze({
    login: unavailable,
    logout: unavailable,
    listAccounts: unavailable,
    createAccount: unavailable,
    createPostulante: unavailable,
    listPostulantes: unavailable,
    updatePostulante: unavailable,
    deactivatePostulante: unavailable,
    changeOwnPassword: unavailable,
    getAdministratorProfile: unavailable,
    updateAdministratorProfile: unavailable,
    resetAccountPassword: unavailable,
    deactivate: unavailable,
  });
}

function createDefaultHubDependencies() {
  const authConfig = getHubAuthConfig();
  const csrfProtection = createHubCsrfProtection(authConfig);
  const recoveryService = authConfig.configured ? createHubRecoveryService({ client: supabase }) : null;
  const visibilityResolver = createAssignedTrainerVisibilityResolver();
  const repository = createSupabaseHubRepository({
    client: supabase,
    trainerVisibilityResolver: visibilityResolver,
  });
  const administrationService = createHubAdministrationService({
    client: supabase,
    trainerVisibilityResolver: visibilityResolver,
    isScopedAssignmentAvailable: recoveryService?.isAvailable,
  });
  const auditorService = createHubAuditorService({
    repository: createSupabaseHubAuditorRepository({
      client: supabase,
    }),
    sessionReportReader: buildSessionReport,
    actionLogReader: getSessionActionLog,
  });
  const focusedPracticeRepository = createSupabaseHubFocusedPracticeRepository({
    client: supabase,
  });
  const assessmentService = createHubAssessmentService({ client: supabase });

  if (!authConfig.configured) {
    return {
      authConfig,
      csrfProtection,
      identityVerifier: createUnconfiguredHubIdentityVerifier(),
      accountService: unavailableAccountService(),
      repository,
      administrationService,
      auditorService,
      focusedPracticeRepository,
      assessmentService,
    };
  }

  const authClientFactory = () => createSupabaseAuthClient({
    url: authConfig.supabaseUrl,
    anonKey: authConfig.anonKey,
  });
  return {
    authConfig,
    csrfProtection,
    identityVerifier: createSupabaseHubIdentityVerifier({
      authClientFactory,
      serviceClient: supabase,
      recoveryService,
      config: authConfig,
    }),
    accountService: createHubAccountService({
      authClientFactory,
      serviceClient: supabase,
      authConfig,
      csrfProtection,
      recoveryService,
    }),
    recoveryService,
    repository,
    administrationService,
    auditorService,
    focusedPracticeRepository,
    assessmentService,
  };
}

export function createApp(options = {}) {
  const defaults = createDefaultHubDependencies();
  const hubIdentityVerifier = options.hubIdentityVerifier || defaults.identityVerifier;
  const hubRepository = options.hubRepository || defaults.repository;
  const hubCsrfProtection = options.hubCsrfProtection || defaults.csrfProtection;
  const hubAccountService = options.hubAccountService || defaults.accountService;
  const recoveryService = options.hubRecoveryService || (options.hubAccountService ? undefined : defaults.recoveryService);
  const hubAdministrationService = options.hubAdministrationService || defaults.administrationService;
  const hubAuditorService = options.hubAuditorService || defaults.auditorService;
  const focusedPracticeRepository = options.focusedPracticeRepository || defaults.focusedPracticeRepository;
  const hubAssessmentService = options.hubAssessmentService || defaults.assessmentService;
  const app = express();
  app.disable('x-powered-by');
  app.use(httpSecurity);
  app.locals.hubIdentityVerifier = hubIdentityVerifier;
  app.locals.hubAuthConfig = defaults.authConfig;
  app.locals.simulatorAuthRequired = options.simulatorAuthRequired ?? (process.env.NODE_ENV === 'production' || process.env.TREZ_SIMULATOR_AUTH_REQUIRED === 'true');

  app.use(
    cors({
      origin: [
        'http://localhost:5173',
        process.env.CLIENT_URL
      ],
      credentials: true,
    })
  );

  app.use(express.json({limit:'100kb', inflate:false}));
  app.use('/api/hub/auth/login', createLoginLimiter());
  const readiness = createReadiness({client:supabase,worker:()=>app.locals.simulationWorker,required:process.env.NODE_ENV==='production'||process.env.TREZ_DURABLE_SIMULATION==='true'});
  app.get(['/ready', '/api/ready'], readiness);

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      message: 'Simulador-dos backend running'
    });
  });

  const simulatorAccess = app.locals.simulatorAuthRequired
    ? createSimulatorAccess({identityVerifier:hubIdentityVerifier,csrfProtection:hubCsrfProtection,client:supabase}) : [];
  app.use('/api/sessions', ...simulatorAccess, sessionRoutes);
  app.use('/api/operations', ...simulatorAccess, operationRoutes);
  app.use('/api/customers', ...simulatorAccess, customerRoutes);
  app.use('/api/games', ...simulatorAccess, gameRoutes);
  app.use('/api/trainer', ...simulatorAccess, trainerRoutes);
  if (defaults.authConfig.configured) {
    app.use('/api/hub/auth', createHubAuthRouter({
      accountService: hubAccountService,
      recoveryService,
      csrfProtection: hubCsrfProtection,
    }));
  } else {
    app.use('/api/hub/auth', (_req, res) => {
      res.status(503).json({
        error: {
          code: 'HUB_IDENTITY_PROVIDER_UNAVAILABLE',
          message: 'Trez Training Hub authentication is not configured.',
        },
      });
    });
  }
  app.use(
    '/api/hub',
    createHubRouter({
      directory: options.hubDirectory || (options.hubRepository ? undefined : createHubDirectory(supabase)),
      queueHealth: async identity => {const result=await supabase.rpc('hub_runtime_queue_health',{p_external_subject:identity.subjectId});if(result.error)throw new HubError(503,'HUB_RUNTIME_UNAVAILABLE','Runtime diagnostics are unavailable.');return result.data;},
      identityVerifier: hubIdentityVerifier,
      repository: hubRepository,
      csrfProtection: hubCsrfProtection,
      accountService: hubAccountService,
      recoveryService,
      administrationService: hubAdministrationService,
      auditorService: hubAuditorService,
      focusedPracticeRepository,
      assessmentService: hubAssessmentService,
      workspaceService: options.hubWorkspaceService || createHubWorkspaceService({ client: supabase }),
      accountPracticeService: options.hubAccountPracticeService || createHubAccountPracticeService({ client: supabase }),
      evaluationRuntimeService: options.hubEvaluationRuntimeService || createHubEvaluationRuntimeService({ client: supabase }),
      mediaService:options.hubMediaService||createHubMediaService({client:supabase}),
      cohortService:options.hubCohortService||createHubCohortService({client:supabase}),
      trainingAssignmentService:options.hubTrainingAssignmentService||createHubTrainingAssignmentService({client:supabase}),
      contentTranslationService:options.hubContentTranslationService||createHubContentTranslationService({client:supabase}),
      studioService: options.hubStudioService || createHubStudioService({ client: supabase, enabled: process.env.TREZ_HUB_STUDIO_ENABLED === 'true', pilotEnabled: process.env.TREZ_HUB_STUDIO_PILOT_ENABLED === 'true' }),
    })
  );

  return app;
}

const app = createApp();

export default app;
