/** A realistic operator course: fifteen ordered steps with four checkpoints. */
const titles = [
  'Operator Foundations', 'Balances and Panels', 'Finding the Exact Customer', 'Creating Accounts', 'Add Credits',
  'Withdraw Credits', 'Password Reset', 'Game Platform Exceptions', 'Checkpoint 1 — Game Platforms', 'Mixed-Operation Practice',
  'Checkpoint 2 — Operations', 'Backend and Customer Experience', 'Checkpoint 3 — Movements and Customer Experience', 'Shift Readiness', 'Final Full-Shift Assessment',
];
const checkpoints = {9: 'checkpoint-game-platforms', 11: 'checkpoint-operations', 13: 'checkpoint-movements-customer-experience', 15: 'final-pretraining-readiness'};
const spanish = {
  'Trez Operator Foundation': 'Fundamentos para operadores Trez', 'Operator Foundations': 'Fundamentos del operador', 'Balances and Panels': 'Saldos y paneles', 'Finding the Exact Customer': 'Buscar al cliente exacto',
  'Creating Accounts': 'Crear cuentas', 'Add Credits': 'Agregar créditos', 'Withdraw Credits': 'Retirar créditos', 'Password Reset': 'Restablecer contraseñas', 'Game Platform Exceptions': 'Excepciones de las plataformas',
  'Checkpoint 1 — Game Platforms': 'Control 1 — Plataformas de juegos', 'Mixed-Operation Practice': 'Práctica de operaciones mixtas', 'Checkpoint 2 — Operations': 'Control 2 — Operaciones',
  'Backend and Customer Experience': 'Backend y experiencia del cliente', 'Checkpoint 3 — Movements and Customer Experience': 'Control 3 — Movimientos y experiencia del cliente',
  'Shift Readiness': 'Preparación para el turno', 'Final Full-Shift Assessment': 'Evaluación final de turno completo',
  'Learn when to add credits, then practice it safely.': 'Aprende cuándo agregar créditos y luego practícalo de forma segura.',
  'When to add credits': 'Cuándo agregar créditos', 'Check the request': 'Revisa la solicitud', 'Confirm the rule': 'Confirma la regla',
};

export async function learnerCourse(page, {completed = 4, attempts = [], published = true} = {}) {
  const state = {completed, activities: new Set(), writes: [], failNext: false, assignments: []};
  const module = position => {
    const done = position <= state.completed;
    const code = checkpoints[position];
    const status = id => done || state.activities.has(id) ? 'completed' : 'not_started';
    const activities = code ? [{id: `check-${position}`, type: 'assessment', content: {executionKind: 'official_evaluation', evaluationCode: code}, title: titles[position - 1]}]
      : position === 5 ? [
        {id: 'read', type: 'article', title: 'When to add credits', content: {sections: [
          {title: 'Before you load', paragraphs: ['Add credits only after the request names the exact customer and the amount is confirmed.', 'Check the game balance first, because a second load cannot be taken back by the customer.'], items: ['Match the player ID.', 'Match the amount.', 'Load once, then check the result.']},
        ]}},
        {id: 'check', type: 'checklist', title: 'Check the request', content: {items: ['The player ID matches the request.', 'The amount is confirmed.']}},
        {id: 'confirm', type: 'acknowledgement', title: 'Confirm the rule', content: {statement: 'I will load credits once and check the result before I reply.'}},
      ] : [{id: `read-${position}`, type: 'article', title: `Read: ${titles[position - 1]}`, content: {paragraphs: [`Everything you need for ${titles[position - 1]}.`]}}];
    return {
      id: `m${position}`, title: titles[position - 1], position, available: position <= state.completed + 1, provisional: true,
      summary: position === 5 ? 'Learn when to add credits, then practice it safely.' : '',
      status: done ? 'completed' : activities.some(item => state.activities.has(item.id)) ? 'in_progress' : 'not_started',
      prerequisiteModuleIds: position > 1 ? [`m${position - 1}`] : [],
      activities: activities.map(activity => ({provisional: true, scored: false, ...activity, status: status(activity.id)})),
    };
  };
  await page.routeWebSocket('**/socket.io/**', socket => socket.close());
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') state.writes.push(path);
    let json = path.endsWith('/settings') ? {sessionTimeoutMinutes: 30} : {};
    if (path.endsWith('/context')) json = {subject: {id: 'learner', displayName: 'Ana Rivera', roles: ['POSTULANTE']}};
    if (path.endsWith('/csrf')) json = {csrfToken: 'fixture'};
    if (path.endsWith('/learning-path')) json = {displayTranslations: {es: spanish}, enrolments: [{id: 'enrolment', course: {id: 'operator', title: 'Trez Operator Foundation', provisional: true}, modules: titles.map((_, index) => module(index + 1))}]};
    if (path.endsWith('/learning-resume')) json = {target: null};
    if (path.endsWith('/studio/learning')) json = {courses: []};
    if (path.endsWith('/training-assignments')) json = {assignments: state.assignments, nextCursor: null};
    if (path.endsWith('/scored-evaluations')) json = {evaluations: Object.entries(checkpoints).map(([position, code], index) => ({
      id: code, stable_code: code, title: titles[position - 1], position: index + 1, evaluation_type: 'checkpoint', publication_status: published ? 'published' : 'draft', is_provisional: !published,
      max_attempts_per_set: 3, duration_minutes: 30, theory_weight: 50, practical_weight: 50, pass_score: 100,
      attemptSet: index === 0 && attempts.length ? {id: 'set', status: 'open', max_attempts: 3} : null, attempts: index === 0 ? attempts : [], attemptsRemaining: index === 0 ? 3 - attempts.length : 3, canSubmit: index === 0 && attempts[0]?.status === 'scored',
    }))};
    const completing = path.match(/\/activities\/([^/]+)\/complete$/);
    if (completing) {
      if (state.failNext) {
        state.failNext = false;
        return route.fulfill({status: 503, json: {error: {}}});
      }
      state.activities.add(completing[1]);
      if (['read', 'check', 'confirm'].every(id => state.activities.has(id))) state.completed = Math.max(state.completed, 5);
      json = {saved: true};
    }
    return route.fulfill({json});
  });
  return state;
}
