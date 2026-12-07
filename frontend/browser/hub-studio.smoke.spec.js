import { expect, test } from '@playwright/test';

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
  await page.goto('/hub');
  await expect(page.getByRole('heading',{name:'Courses',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Open content catalog'})).toHaveCount(0);
  await expect(page.getByRole('img',{name:'Staff onboarding cover'})).toBeVisible();
  await page.getByRole('button',{name:'+ New Course'}).click();
  await expect(page).toHaveURL(/#hub-curriculum\/[a-f0-9-]+$/);
  await page.getByLabel('Course title').fill('Day 1 Orientation');
  await page.getByRole('button',{name:'Add module'}).click();
  await page.getByLabel('Module title').fill('Welcome');
  await page.getByRole('button',{name:'Add lesson'}).click();
  await page.getByLabel('Lesson title').fill('First shift');
  await page.getByLabel('Lesson text').fill('Review the onboarding checklist.');
  await expect.poll(()=>commands.some(command=>command.command==='save'&&command.document.modules[0]?.lessons[0]?.title==='First shift')).toBe(true);
  await page.getByRole('button',{name:'Review and publish'}).click();
  await page.getByRole('button',{name:'Alex Learner'}).click();
  await page.getByRole('button',{name:'Submit for approval'}).click();
  await expect(page.getByRole('status').filter({hasText:'Sent for approval.'})).toBeVisible();
  expect(commands.at(-1).command).toBe('submit');
  expect(course.audience.learnerIds).toEqual(['learner-test']);
  expect(commands.filter(command=>command.command==='submit')).toHaveLength(1);
  const directUrl=page.url();
  await page.goBack();
  await expect(page.getByRole('button',{name:'+ New Course'})).toBeVisible();
  await page.goto(directUrl);
  await expect(page.getByRole('heading',{name:'Day 1 Orientation'})).toBeVisible();
  await page.getByRole('link',{name:'Assignments',exact:true}).click();
  const before=catalogReads;
  await page.getByRole('link',{name:'Courses',exact:true}).click();
  await expect.poll(()=>catalogReads).toBeGreaterThan(before);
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

test('learner keeps prior in-progress training and can start a required updated release',async({page})=>{
  const old={courseId:'course',releaseId:'v1',version:1,enrolmentId:'enrolment1',studiedAt:'2026-12-01',requiredLessons:5,completedRequired:2,completedLessons:[],document:{title:'Day 1 Orientation'}};
  const updated={...old,releaseId:'v2',version:2,enrolmentId:'enrolment2',studiedAt:null,completedRequired:0};
  const commands=[];
  await page.route('**/api/hub/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/hub','');
    if(path==='/context')return route.fulfill({json:{subject:{id:'studio-learner',roles:['POSTULANTE']}}});
    if(path==='/learning-path')return route.fulfill({json:{enrolments:[]}});
    if(path==='/auth/csrf')return route.fulfill({json:{csrfToken:'studio-test'}});
    if(path==='/studio/learning')return route.fulfill({json:{courses:[old,updated]}});
    if(path==='/studio/learning/v2'){
      if(route.request().method()==='POST'){commands.push(route.request().postDataJSON());return route.fulfill({json:{enrolmentId:updated.enrolmentId}});}
      return route.fulfill({json:{courses:[{...updated,document:{title:'Day 1 Orientation',modules:[]}}]}});
    }
    return route.fulfill({json:{}});
  });
  await page.goto('/hub');
  await expect(page.getByRole('button',{name:'Resume: Day 1 Orientation'})).toBeVisible();
  await expect(page.getByText('40% complete').first()).toBeVisible();
  await expect(page.getByText('System settings')).toHaveCount(0);
  await page.getByRole('button',{name:'Start required update v2'}).click();
  await expect(page.getByRole('heading',{name:'Day 1 Orientation'})).toBeVisible();
  await expect.poll(()=>commands).toEqual([{command:'start'}]);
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
