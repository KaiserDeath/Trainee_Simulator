import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { selectHubLanguage } from './hubProfileControls.js';

const audience={mode:'selected',learnerIds:[],cohortIds:[],futureMembers:false,allLearners:false};
const learner={id:'learner-test',label:'Alex Learner'};
const release='cd7674cc-f016-4806-9f2d-cb4724714809';
const coverCourse={id:'another-course',title:'Onboarding Basics',coverAssetId:'cover-asset',moduleCount:1,enrolled:0};

test('trainer creates, autosaves and submits from the course workspace',async({page})=>{
  let course;
  let catalogReads=0;
  const commands=[];
  await page.route('**/api/hub/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/hub','');
    if(path==='/context')return route.fulfill({json:{subject:{id:'studio-trainer',displayName:'Trez Trainer',roles:['TRAINER']}}});
    if(path==='/auth/csrf')return route.fulfill({json:{csrfToken:'studio-test'}});
    if(path==='/workspace/catalog')return route.fulfill({json:{courses:[],modules:[],activities:[]}});
    if(path==='/studio/audience')return route.fulfill({json:{people:[learner],cohorts:[],reviewers:[]}});
    if(path==='/media/cover-asset/access')return route.fulfill({json:{asset:{mimeType:'image/png',altText:'Staff onboarding cover'},url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4pUAAAAASUVORK5CYII='}});
    if(path==='/studio/courses'){
      catalogReads++;
      return route.fulfill({json:{enabled:true,courses:course?[course,coverCourse]:[coverCourse],notifications:[]}});
    }
    if(path.startsWith('/studio/courses/')){
      if(route.request().method()==='GET')return route.fulfill({json:{courses:[course]}});
      const body=route.request().postDataJSON();
      commands.push(body);
      if(body.command==='create')course={id:path.split('/').at(-1),title:body.document.title,document:body.document,releaseId:release,draftStatus:'draft',revision:1,audience,moduleCount:0,enrolled:0};
      if(body.command==='save')course={...course,document:body.document,audience:body.audience,title:body.document.title,revision:course.revision+1,moduleCount:body.document.modules.length};
      if(body.command==='submit')course={...course,draftStatus:'pending_review'};
      return route.fulfill({json:{revision:course.revision,state:body.command==='submit'?'pending_review':undefined}});
    }
    if(path==='/trainer/postulantes')return route.fulfill({json:{postulantes:[],page:{total:0,nextCursor:null}}});
    return route.fulfill({json:{}});
  });
  await page.goto('/hub#hub-curriculum');
  await expect(page.getByRole('heading',{name:'Courses',exact:true,level:1})).toBeVisible();
  await expect(page.getByRole('button',{name:'Open content catalog'})).toHaveCount(0);
  await expect(page.getByRole('rowheader',{name:'Onboarding Basics'})).toBeVisible();
  await page.getByRole('button',{name:'New course'}).click();
  await expect(page).toHaveURL(/#hub-curriculum\/[a-f0-9-]+$/);
  await page.getByLabel('Course title').fill('Day 1 Orientation');
  await page.getByRole('button',{name:'Add module'}).click();
  await page.getByLabel('Module title').fill('Welcome');
  await page.getByRole('button',{name:'Add lesson'}).click();
  await page.getByLabel('Lesson title').fill('First shift');
  await page.getByLabel('Lesson text').fill('Review the onboarding checklist.');
  await expect.poll(()=>commands.some(command=>command.command==='save'&&command.document.modules[0]?.lessons[0]?.title==='First shift')).toBe(true);
  await page.getByRole('button',{name:'Review and submit'}).click();
  await page.getByRole('button',{name:'Alex Learner'}).click();
  await page.getByRole('button',{name:'Submit for approval'}).click();
  await expect(page.getByRole('status').filter({hasText:'Sent for approval.'})).toBeVisible();
  expect(commands.at(-1).command).toBe('submit');
  expect(course.audience.learnerIds).toEqual(['learner-test']);
  expect(commands.filter(command=>command.command==='submit')).toHaveLength(1);
  const directUrl=page.url();
  await page.goBack();
  await expect(page.getByRole('button',{name:'New course'})).toBeVisible();
  await page.goto(directUrl);
  await expect(page.getByRole('heading',{name:'Day 1 Orientation'})).toBeVisible();
  await page.getByRole('navigation',{name:'Hub tools',exact:true}).getByRole('link',{name:'Learners',exact:true}).click();
  const before=catalogReads;
  await page.getByRole('link',{name:'Courses',exact:true}).click();
  await expect.poll(()=>catalogReads).toBeGreaterThan(before);
});

test('Admin Studio keeps the assignment outcome visible and distinguishes a retry with zero new assignments', async ({page}) => {
  const course = { ...coverCourse, liveNumber:1 };
  let submissions = 0;
  await page.route('**/api/hub/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/hub','');
    if (path === '/context') return route.fulfill({json:{subject:{id:'studio-admin',roles:['ADMIN']}}});
    if (path === '/trainer/postulantes' || path === '/staff/postulantes') return route.fulfill({json:{postulantes:[]}});
    if (path === '/workspace/catalog') return route.fulfill({json:{courses:[],modules:[],activities:[]}});
    if (path === '/auth/csrf') return route.fulfill({json:{csrfToken:'studio-test'}});
    if(path==='/media/cover-asset/access')return route.fulfill({json:{asset:{mimeType:'image/png',altText:'Staff onboarding cover'},url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4pUAAAAASUVORK5CYII='}});
    if (path === '/studio/audience') return route.fulfill({json:{people:[learner],cohorts:[]}});
    if (path === '/studio/audience/preview') return route.fulfill({json:{count:1}});
    if (path === '/studio/courses') return route.fulfill({json:{enabled:true,courses:[course]}});
    if (path === `/studio/courses/${course.id}`) {
      expect(route.request().postDataJSON().audience.learnerIds).toEqual([learner.id]);
      submissions++;
      if (submissions === 1) return route.fulfill({status:503,json:{error:{message:'Course Studio data is temporarily unavailable.'}}});
      return route.fulfill({json:{assigned:submissions === 2 ? 1 : 0}});
    }
    return route.fulfill({json:{}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/hub#hub-curriculum');
  await expect(page.getByRole('img',{name:'Staff onboarding cover'})).toBeVisible();
  const open = page.getByRole('button',{name:'Assign',exact:true});
  const dialog = page.getByRole('dialog');
  const assign = dialog.getByRole('button',{name:'Assign course',exact:true});
  await open.click();
  await dialog.getByRole('button',{name:learner.label}).click();
  await assign.click();
  await expect(dialog.getByRole('alert')).toBeFocused();
  await assign.click();
  await expect(dialog.getByRole('status')).toHaveText('1 new assignment');
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await open.click();
  await dialog.getByRole('button',{name:learner.label}).click();
  await assign.click();
  await expect(dialog.getByRole('heading',{name:'No new assignments',exact:true})).toBeFocused();
});

test('HR opens one recovery dialog from a learner record',async({page})=>{
  const id='cd7674cc-f016-4806-9f2d-cb4724714810';
  const account={id,username:'Alearner',displayName:'Alex Learner',status:'active',canResetPassword:true,enrolments:[]};
  await page.route('**/api/hub/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/hub','');
    if(path==='/context')return route.fulfill({json:{subject:{id:'studio-hr',displayName:'People Team',roles:['RRHH']}}});
    if(path==='/auth/csrf')return route.fulfill({json:{csrfToken:'studio-test'}});
    if(path==='/trainer/postulantes')return route.fulfill({json:{postulantes:[account],page:{total:1,nextCursor:null}}});
    if(path==='/trainer/postulantes/'+id)return route.fulfill({json:{postulante:account}});
    if(path==='/staff/postulantes/'+id+'/password-reset')return route.fulfill({json:{recoveryCode:'fictional-browser-code'}});
    return route.fulfill({json:{postulantes:[account]}});
  });
  await page.goto('/hub#hub-detail/'+id+'/overview');
  await page.getByRole('button',{name:'Reset password'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('button',{name:'Create recovery code'}).click();
  await expect(page.getByRole('heading',{name:'Recovery code ready'})).toBeVisible();
  await expect(page.getByText('fictional-browser-code')).toBeVisible();
});

test('learner resumes a release, recovers a saved lesson, and continues without repeating the write',async({page})=>{
  const old={courseId:'course',releaseId:'v1',version:1,enrolmentId:'enrolment1',studiedAt:'2026-12-01',requiredLessons:5,completedRequired:2,completedLessons:[],document:{title:'Day 1 Orientation'}};
  const updated={...old,releaseId:'v2',version:2,enrolmentId:'enrolment2',studiedAt:null,requiredLessons:3,completedRequired:1};
  const completed=['first'];
  const commands=[];
  await page.route('**/api/hub/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/hub','');
    if(path==='/context')return route.fulfill({json:{subject:{id:'studio-learner',roles:['POSTULANTE']}}});
    if(path==='/learning-path')return route.fulfill({json:{enrolments:[]}});
    if(path==='/auth/csrf')return route.fulfill({json:{csrfToken:'studio-test'}});
    if(path==='/studio/learning')return route.fulfill({json:{courses:[old,updated]}});
    if(path==='/studio/learning/v2'){
      if(route.request().method()==='POST'){
        const command=route.request().postDataJSON();
        commands.push(command);
        if(command.command==='start')return route.fulfill({json:{enrolmentId:updated.enrolmentId}});
        if(!completed.includes(command.lessonId))completed.push(command.lessonId);
        if(command.lessonId==='next')return route.fulfill({status:503,json:{}});
        updated.completedAt='2026-12-07';
        return route.fulfill({json:{passed:true,courseComplete:true}});
      }
      return route.fulfill({json:{courses:[{...updated,completedLessons:completed,document:{title:'Day 1 Orientation',minutes:15,modules:[{id:'module',title:'First module',lessons:[
        {id:'first',title:'Orientation review',body:'Already completed.'},
        {id:'next',title:'Next required lesson',body:'Resume here.'},
        {id:'final',title:'Final required lesson',body:'Finish here.'},
      ]}]}}]}});
    }
    return route.fulfill({json:{}});
  });
  await page.goto('/hub');
  await expect(page.getByRole('button',{name:'Continue',exact:true})).toBeVisible();
  await expect(page.getByText('40% complete').first()).toBeVisible();
  await expect(page.getByText('System settings')).toHaveCount(0);
  await page.getByRole('button',{name:'Start required update v2'}).click();
  await expect(page).toHaveURL(/#\/studio\/releases\/v2$/);
  await expect(page.getByRole('heading',{name:'Next required lesson',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Day 1 Orientation',exact:true,level:1})).toBeVisible();
  await expect(page.getByText('Lesson 2 of 3',{exact:true})).toBeVisible();
  await expect(page.getByText('Already completed.',{exact:true})).toBeHidden();
  await page.getByRole('link',{name:/Orientation review/}).click();
  await expect(page.getByRole('heading',{name:'Orientation review',exact:true})).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading',{name:'Next required lesson',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Complete and continue',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Progress could not be confirmed.');
  await expect(page.getByRole('button',{name:'Complete and continue',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Refresh progress',exact:true}).click();
  await expect(page.locator('.hub-activity-header').getByText('Completed',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Next: Final required lesson',exact:true}).click();
  await expect(page).toHaveURL(/\?lesson=final$/);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Final required lesson',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Complete and continue',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Day 1 Orientation is done',exact:true})).toBeVisible();
  await selectHubLanguage(page, 'Español');
  await page.setViewportSize({width:320,height:850});
  await expect(page.getByRole('heading',{name:'Terminaste Day 1 Orientation',exact:true})).toBeVisible();
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  expect(results.violations.map(({id,nodes})=>[id,nodes.map(node=>node.target)])).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('link',{name:'Volver a mi curso',exact:true}).click();
  await expect(page).toHaveURL(/#\/home$/);
  expect(commands).toEqual([{command:'start'},{command:'complete',lessonId:'next',choice:null},{command:'complete',lessonId:'final',choice:null}]);
});

test('a Studio deep link can open only an enrolled release and does not enroll the learner',async({page})=>{
  const writes=[];
  await page.route('**/api/hub/**',route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(route.request().method()==='POST')writes.push(pathname);
    if(pathname.endsWith('/context'))return route.fulfill({json:{subject:{id:'studio-learner',roles:['POSTULANTE']}}});
    if(pathname.endsWith('/learning/preview'))return route.fulfill({json:{courses:[{releaseId:'preview',document:{title:'Optional course preview',modules:[]}}]}});
    return route.fulfill({json:{courses:[],enrolments:[]}});
  });
  await page.goto('/hub#/studio/releases/preview?lesson=foreign');
  await expect(page.getByRole('alert')).toContainText('This course could not be opened.');
  await expect(page.getByText('Optional course preview',{exact:true})).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('sign-in recovery uses one form and returns the learner to sign-in',async({page})=>{
  let recovered;
  await page.route('**/api/hub/**',route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/hub','');
    if(path==='/auth/csrf')return route.fulfill({json:{csrfToken:'studio-test'}});
    if(path==='/auth/recovery-status')return route.fulfill({json:{available:true}});
    if(path==='/auth/recover'){
      recovered=route.request().postDataJSON();
      return route.fulfill({json:{changed:true}});
    }
    return route.fulfill({status:401,json:{error:{message:'Authentication is required.'}}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/hub');
  await expect(page.getByRole('textbox',{name:'Username',exact:true})).toHaveCount(1);
  await page.getByText('Trouble signing in?',{exact:true}).click();
  const recovery=page.locator('.hub-sign-in-help');
  await recovery.getByLabel('Username',{exact:true}).fill('Alex');
  await recovery.getByLabel('Recovery code',{exact:true}).fill('fictional-code');
  await recovery.getByLabel('New password',{exact:true}).fill('New-fixture-password');
  await recovery.getByRole('button',{name:'Set new password'}).click();
  await expect(recovery.getByRole('status')).toHaveText('Your password has been changed. Sign in with your new password.');
  await expect(page.locator('#hub-sign-in-username')).toBeFocused();
  expect(recovered.username).toBe('Alex');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

for (const spanish of [false, true]) {
  for (const width of [1280, 390]) {
    test(`Studio submission and approval in ${spanish ? 'Spanish' : 'English'} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      let administrator = false;
      const group = { id: 'group-one', label: 'Onboarding team' };
      const reviewer = { id: 'admin-test', label: 'Studio administrator' };
      const record = {
        id: 'bc754450-d240-4c22-a11f-9eac94221bd4', releaseId: release, revision: 1, title: 'Review course',
        draftStatus: 'draft', reviewers: [reviewer], moduleCount: 0,
        audience: { ...audience, learnerIds: [learner.id], cohortIds: [group.id], futureMembers: true, dueOn: '2027-01-14' },
        document: { title: 'Review course', titleEs: '', description: '', descriptionEs: '', minutes: null, bilingual: false, modules: [] },
      };
      await page.route('**/api/hub/**', async route => {
        const path = new URL(route.request().url()).pathname.replace('/api/hub', '');
        if (path === '/context') return route.fulfill({ json: { subject: {
          id: administrator ? reviewer.id : 'studio-trainer', displayName: 'Studio staff',
          roles: administrator ? ['ADMIN'] : ['TRAINER'],
        } } });
        if (path === '/auth/csrf') return route.fulfill({ json: { csrfToken: 'studio-test' } });
        if (path === '/trainer/postulantes') return route.fulfill({ json: { postulantes: [], page: { total: 0, nextCursor: null } } });
        if (path === '/studio/audience') return route.fulfill({ json: { people: [learner], cohorts: [group] } });
        if (path === '/studio/audience/preview') return route.fulfill({ json: { count: 2 } });
        if (path === '/studio/courses') return route.fulfill({ json: { enabled: true, courses: [record], canReview: administrator } });
        if (path === '/studio/courses/'+record.id) {
          if (route.request().method() === 'GET') return route.fulfill({ json: { courses: [{ ...record, canApprove: administrator }] } });
          const body = route.request().postDataJSON();
          if (body.command === 'save') {
            Object.assign(record, { document: body.document, audience: body.audience, revision: record.revision + 1 });
            return route.fulfill({ json: { revision: record.revision } });
          }
          if (body.command === 'submit') {
            if (!body.document.modules.length) return route.fulfill({ status: 400, json: { error: {
              code: 'HUB_STUDIO_INVALID', message: 'Add a title and at least one complete lesson to each module.',
            } } });
            record.draftStatus = 'pending_review';
            return route.fulfill({ json: { state: 'pending_review' } });
          }
          if (body.command === 'approve') {
            Object.assign(record, { draftStatus: null, liveNumber: 1 });
            return route.fulfill({ json: { state: 'published', assigned: 2 } });
          }
        }
        return route.fulfill({ json: {} });
      });
      const name = (en, es) => spanish ? es : en;
      await page.goto('/hub#hub-curriculum/'+record.id);
      if (spanish) await selectHubLanguage(page, 'Español');
      await page.getByRole('button', { name: name('Review and submit', 'Revisar y enviar para aprobación') }).click();
      await page.getByRole('button', { name: name('Submit for approval', 'Enviar para aprobación'), exact: true }).click();
      const alert = page.getByRole('alert').filter({ hasText: name('Add a title', 'Agrega un título') });
      await expect(alert).toBeFocused();
      await expect(alert).toBeInViewport();
      await page.locator('.hub-studio-publish input[type=date]').fill('2027-01-15');
      await expect(alert).toHaveCount(0);
      await page.locator('.hub-studio-publish input[type=date]').fill('2027-01-14');
      await page.getByRole('button', { name: name('Submit for approval', 'Enviar para aprobación'), exact: true }).click();
      await expect(alert).toBeFocused();
      await alert.getByRole('button', { name: name('Return to course content', 'Volver al contenido del curso') }).click();
      await expect(page.locator('.hub-studio-canvas')).toBeFocused();
      await page.getByRole('button', { name: name('Add module', 'Agregar módulo') }).click();
      await page.getByRole('button', { name: name('Add lesson', 'Agregar lección') }).click();
      const removeLesson = page.getByRole('button', { name: name('Remove lesson', 'Quitar lección'), exact: true });
      page.once('dialog', async dialog => {
        expect(dialog.message()).toBe(name('Remove this lesson from the draft?', '¿Quitar esta lección del borrador?'));
        await dialog.dismiss();
      });
      await removeLesson.click();
      await expect(removeLesson).toBeVisible();
      page.once('dialog', dialog => dialog.accept());
      await removeLesson.click();
      await expect(removeLesson).toHaveCount(0);
      const removeModule = page.getByRole('button', { name: name('Remove module', 'Quitar módulo'), exact: true });
      page.once('dialog', async dialog => {
        expect(dialog.message()).toBe(name('Remove this module and its lessons from the draft?', '¿Quitar este módulo y sus lecciones del borrador?'));
        await dialog.dismiss();
      });
      await removeModule.click();
      await expect(removeModule).toBeVisible();
      await page.getByRole('button', { name: name('Add lesson', 'Agregar lección') }).click();
      await page.getByLabel(name('Lesson text', 'Texto de la lección')).fill('Practice the onboarding checklist.');
      await page.getByLabel(name('Knowledge check question', 'Pregunta de repaso')).fill('What should you use?');
      await page.getByRole('textbox', { name: name('Answer 1', 'Respuesta 1'), exact: true }).fill('The checklist');
      await page.getByRole('textbox', { name: name('Answer 2', 'Respuesta 2'), exact: true }).fill('A guess');
      await page.getByRole('combobox', { name: name('Correct answer', 'Respuesta correcta'), exact: true }).selectOption('0');
      await page.getByRole('checkbox', { name: name('Include Spanish', 'Incluir español') }).check();
      const language = page.getByRole('combobox', { name: name('Course content language', 'Idioma del contenido del curso') });
      await expect(page.locator('.hub-studio-canvas').getByRole('combobox', { name: name('Course content language', 'Idioma del contenido del curso') })).toBeVisible();
      await language.selectOption('es');
      await page.getByLabel(name('Course title', 'Título del curso')).fill('Curso de verificación');
      await page.getByLabel(name('Knowledge check question', 'Pregunta de repaso')).fill('¿Qué debes usar?');
      await page.getByRole('textbox', { name: name('Answer 1', 'Respuesta 1'), exact: true }).fill('La lista de verificación');
      await page.getByRole('textbox', { name: name('Answer 2', 'Respuesta 2'), exact: true }).fill('Una suposición');
      await page.getByRole('button', { name: name('Review and submit', 'Revisar y enviar para aprobación') }).click();
      await expect(page.getByRole('heading', { name: name('People', 'Personas'), level: 3 })).toBeVisible();
      await expect(page.getByRole('heading', { name: name('Groups', 'Grupos'), level: 3 })).toBeVisible();
      const futureMembers = page.getByRole('checkbox', { name: name('Include future group members', 'Incluir a futuros miembros de los grupos') });
      expect(await futureMembers.evaluate(input => {
        const label = input.closest('label');
        return getComputedStyle(label).display === 'flex' && input.getBoundingClientRect().left - label.getBoundingClientRect().left < 12;
      })).toBe(true);
      await page.getByRole('button', { name: name('Submit for approval', 'Enviar para aprobación'), exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: name('Sent for approval.', 'Enviado para aprobación.') })).toBeVisible();

      await expect(language).toHaveValue('es');
      await expect(page.getByRole('heading', { name: 'Curso de verificación', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: name('Preview as learner', 'Vista previa del participante'), exact: true })).toHaveCount(0);
      await expect(page.getByRole('region', { name: name('Course preview', 'Vista previa del curso'), exact: true })).toBeVisible();
      await expect(page.getByText(name('Correct answer', 'Respuesta correcta'), { exact: true })).toHaveCount(0);

      administrator = true;
      await page.goto('/hub#hub-curriculum');
      await page.reload();
      if (spanish) await selectHubLanguage(page, 'Español');
      await page.getByRole('button', { name: name('Open review', 'Abrir revisión'), exact: true }).click();
      await expect(page.getByRole('button', { name: name('Preview as learner', 'Vista previa del participante'), exact: true })).toHaveCount(0);
      await expect(page.getByRole('region', { name: name('Course preview', 'Vista previa del curso'), exact: true })).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: 'The checklist' })).toContainText(name('Correct answer', 'Respuesta correcta'));
      await language.selectOption('es');
      await expect(page.getByRole('listitem').filter({ hasText: 'La lista de verificación' })).toContainText(name('Correct answer', 'Respuesta correcta'));
      const feedback = page.getByRole('textbox', { name: name('Feedback for the author', 'Comentarios para el autor') });
      await expect(feedback).toHaveAccessibleDescription(name('Feedback is required to request changes.', 'Escribe un comentario para solicitar cambios.'));
      const changes = page.getByRole('button', { name: name('Request changes', 'Solicitar cambios') });
      await expect(changes).toBeDisabled();
      await feedback.fill('Please review the example.');
      await expect(changes).toBeEnabled();
      const summary = page.getByRole('heading', { name: name('Submitted audience', 'Destinatarios de la solicitud') }).locator('..');
      await expect(summary).toContainText(learner.label);
      await expect(summary).toContainText(group.label);
      await expect(summary).toContainText(name('Includes future group members', 'Incluye a futuros miembros de los grupos'));
      await expect(summary).toContainText(/14.*2027/);
      await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
      await page.getByRole('button', { name: name('Approve and publish', 'Aprobar y publicar') }).click();
      await expect(page.getByRole('status').filter({ hasText: name('Published. 2 new assignments.', 'Publicado. 2 nuevas asignaciones.') })).toBeVisible();
    });
  }
}
