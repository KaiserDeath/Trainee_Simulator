import { openHubProfile, selectHubLanguage } from './hubProfileControls.js';
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
const output='../outputs/ui-ux-refinement-2026-11-16';
fs.mkdirSync(new URL('../../outputs/ui-ux-refinement-2026-11-16/',import.meta.url),{recursive:true});
const person={id:'person-1',username:'Aexample',displayName:'Example Learner',status:'active',enrolments:[]};
const attempt={id:'old-attempt',identity_id:person.id,source:'governed_evaluation',evaluationTitle:'Recorded evaluation',attempt_number:1,attempt_in_set:1,started_at:'2024-01-02T12:00:00Z',status:'passed',score:100,officialSubmitted:false,settings_snapshot:{revision:3,evaluationRevision:3},postulante:{id:person.id,display_name:person.displayName,username:person.username},operationResults:[]};
async function fixture(page,role='TRAINER'){
 const state={calls:[],failResults:false,failReport:false,empty:false};
 await page.routeWebSocket('**/socket.io/**',socket=>socket.close());
 await page.route('**/api/hub/**',route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;state.calls.push({path,query:url.search,method:request.method()});
  let data={};
  if(path.endsWith('/context'))data={subject:{id:'fixture-actor',displayName:'UX fixture',roles:[role]}};
  if(path.endsWith('/csrf'))data={csrfToken:'fixture'};
  if(path.endsWith('/learning-path'))data={enrolments:[]};
  if(path.endsWith('/scored-evaluations')){if(state.failResults)return route.fulfill({status:503,json:{error:{}}});data={evaluations:state.empty?[]:[{id:'evaluation',title:'Assigned evaluation',attempts:[]}]};}
  if(path.endsWith('/trainer/postulantes/'+person.id))data={postulante:person};
  if(path.endsWith('/staff/postulantes')||path.endsWith('/trainer/postulantes')){
   if(request.method()==='POST')return route.fulfill({status:400,json:{error:{code:'HUB_VALIDATION_ERROR',message:'The generated username must be at most 64 characters.',details:{fieldErrors:{surname:'USERNAME_LENGTH'}}}}});
   const next=url.searchParams.get('cursor'),searched=url.searchParams.get('search');
   data={postulantes:[searched?{...person,id:'later-person',username:'Llater',displayName:'Later Learner'}:next?{...person,id:'person-2',username:'Bexample'}:person],page:{total:searched?1:1005,nextCursor:searched||next?null:'page-two'}};
  }
  if(path.endsWith('/staff/courses'))data={courses:[]};
  if(path.endsWith('/assessment/settings'))data={settings:{operation_types:[]}};
  if(path.endsWith('/assessment/report')){if(state.failReport)return route.fulfill({status:503,json:{error:{}}});data={attempts:url.searchParams.get('from')?[attempt]:[],truncated:!url.searchParams.get('from'),statistics:{}};}
  if(path.endsWith('/assessment/attempts/old-attempt/evidence'))data={attempt:{...attempt,status:'scored'},questions:[],actions:[]};
  if(path.endsWith('/notes'))data={notes:[],nextCursor:null};
  if(path.endsWith('/evidence')&&!path.includes('/assessment/attempts'))data={attempts:[]};
  return route.fulfill({json:data});
 });return state;
}

test('coaching searches one bounded page and opens later learner directly, without directory traversal',async({page})=>{
 const state=await fixture(page,'RRHH');await page.goto('/hub#hub-coaching');await page.getByRole('button',{name:'Open coaching workspace'}).click();
 await expect(page.locator('[data-coaching-learner]')).toHaveCount(1);
 const directory=()=>state.calls.filter(row=>row.path.endsWith('/staff/postulantes'));
 expect(directory()).toHaveLength(1);expect(directory()[0].query).toContain('limit=50');
 await page.getByRole('searchbox',{name:'Search Participants',exact:true}).fill('Later');expect(directory()).toHaveLength(1);
 await page.getByRole('button',{name:'Search directory',exact:true}).click();await expect(page.getByText('Later Learner',{exact:true})).toBeVisible();
 expect(directory()).toHaveLength(2);expect(directory().some(row=>row.query.includes('cursor='))).toBe(false);
 await page.locator('[data-coaching-learner="later-person"]').click();await expect(page).toHaveURL(/#hub-detail\/later-person\/coaching$/);
 await expect(page.getByText('No saved coaching notes.',{exact:true})).toBeVisible();
 fs.writeFileSync(`${output}/coaching-requests.json`,JSON.stringify({directoryReads:directory().length,limit:50,totalAvailable:1005,automaticPageTraversal:false,detailReads:state.calls.filter(row=>row.path.endsWith('/trainer/postulantes/later-person')).length},null,2));
});

test('record filters retrieve older attempts, link exact evidence, retain stale snapshots and reject missing selection',async({page})=>{
 const state=await fixture(page);await page.goto('/hub#hub-detail/person-1/evaluations');
 await expect(page.getByRole('link',{name:'Results',exact:true})).toHaveAttribute('aria-current','page');
 await expect(page.getByText(/Showing the 500 most recent/)).toBeVisible();
 await page.goto('/hub#hub-detail/person-1/evaluations?from=2020-01-01&to=2020-01-02');await page.getByLabel('From',{exact:true}).fill('2024-01-02');await page.getByLabel('To',{exact:true}).fill('2024-01-02');await page.getByRole('button',{name:'Apply filters',exact:true}).click();
 await expect(page.getByRole('row',{name:/Recorded evaluation.*Attempt 1/})).toBeVisible();
 expect(state.calls.some(row=>row.query.includes('from=2024-01-02')&&row.query.includes('postulanteId=person-1'))).toBe(true);
 await page.getByRole('link',{name:'See details of Recorded evaluation, attempt 1',exact:true}).click();await expect(page).toHaveURL(/evidence\?from=2024-01-02&to=2024-01-02&attempt=old-attempt$/);
 await page.getByRole('button',{name:'Review recorded evidence'}).click();await expect(page.getByRole('heading',{name:'Theory responses'})).toBeVisible();
 expect(state.calls.filter(row=>row.path.endsWith('/old-attempt/evidence'))).toHaveLength(1);
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`${output}/selected-evidence-en-desktop.png`,fullPage:true});
 state.failReport=true;await page.getByRole('button',{name:'Update',exact:true}).click();await expect(page.getByText(/You are seeing the last loaded information/)).toBeVisible();await expect(page.getByRole('heading',{name:'Theory responses'})).toBeVisible();
 await page.evaluate(()=>{location.hash='#hub-detail/person-1/evidence?attempt=foreign&from=2024-01-02&to=2024-01-02';});await expect(page.getByRole('heading',{name:'Attempt unavailable in this date window'})).toBeVisible();
 expect(state.calls.some(row=>row.path.includes('/foreign/evidence'))).toBe(false);
 state.failReport=false;await page.goto('/hub#hub-detail/person-1/evidence?attempt=old-attempt&from=2024-01-02&to=2024-01-02');await expect(page.getByRole('button',{name:'Review recorded evidence'})).toBeVisible();await page.reload();await expect(page.getByRole('button',{name:'Review recorded evidence'})).toBeVisible();
});

test('creation validation focuses linked summary, preserves values and exposes inline error',async({page})=>{
 await fixture(page);await page.goto('/hub#hub-management');await page.getByRole('button',{name:'Add learner',exact:true}).click();
 await page.getByLabel('First name',{exact:true}).fill('Ana');await page.getByLabel('First surname',{exact:true}).fill('x'.repeat(65));await page.getByRole('button',{name:'Create Participant',exact:true}).click();
 const summary=page.locator('.hub-error-summary');await expect(summary).toBeFocused();await expect(page.getByLabel('First name',{exact:true})).toHaveValue('Ana');
 await summary.getByRole('link').click();await expect(page.getByLabel('First surname',{exact:true})).toBeFocused();await expect(page.getByLabel('First surname',{exact:true})).toHaveAttribute('aria-invalid','true');
 await selectHubLanguage(page, 'Español');await expect(page.getByRole('heading',{name:'Revisa el formulario'})).toBeVisible();
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();expect(result.violations).toEqual([]);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:`${output}/form-error-es-390.png`,fullPage:true});
});

test('Results distinguishes unavailable, empty, assigned without attempts and stale data with no writes',async({page})=>{
 const state=await fixture(page,'POSTULANTE');const unavailable=page.getByRole('alert').filter({hasText:'Your checkpoint results could not be loaded.'});
 state.failResults=true;await page.goto('/hub#/results');await expect(unavailable).toBeVisible();await expect(page.getByText('No checkpoints assigned yet.',{exact:true})).toHaveCount(0);
 state.failResults=false;state.empty=true;await page.getByRole('button',{name:'Retry',exact:true}).click();await expect(page.getByText('No checkpoints assigned yet.',{exact:true})).toBeVisible();
 state.empty=false;await page.reload();const row=page.getByRole('row').filter({hasText:'Assigned evaluation'});await expect(row.getByRole('cell',{name:'Not taken',exact:true})).toBeVisible();await expect(row.getByRole('cell',{name:'Not open yet',exact:true})).toBeVisible();
 expect(state.calls.filter(row=>row.method!=='GET')).toEqual([]);
});

for(const role of ['TRAINER','POSTULANTE'])test(`${role} refined views fit both languages, keyboard and text reflow`,async({page})=>{
 await fixture(page,role);await page.emulateMedia({reducedMotion:'reduce'});await page.goto(role==='TRAINER'?'/hub#hub-management':'/hub#/results');
 await openHubProfile(page);await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
 for(const language of ['en','es']){
  await selectHubLanguage(page, language==='es'?'Español':'English');
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();expect(results.violations.map(row=>({id:row.id,nodes:row.nodes.map(node=>node.target)}))).toEqual([]);
   await page.screenshot({path:`${output}/${role.toLowerCase()}-${language}-${width}.png`,fullPage:true});
  }
 }
 if(role==='POSTULANTE')await expect(page.getByRole('navigation',{name:'Navegación de formación'}).getByRole('link')).toHaveText(['Mi curso','Práctica','Resultados']);
 await page.addStyleTag({content:'html {font-size:200% !important}'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement!==document.body)).toBe(true);
});

test('three HR learner cards keep identity and primary action compact with long bilingual names',async({page})=>{
 const state=await fixture(page,'RRHH');await page.route('**/api/hub/staff/postulantes*',route=>route.fulfill({json:{postulantes:[person,{...person,id:'person-2',username:'Bexample',displayName:'María Alejandra Fernández del Castillo'},{...person,id:'person-3',username:'Cexample',displayName:'Example Learner'}],page:{total:3,nextCursor:null}}}));
 await page.setViewportSize({width:390,height:844});await page.goto('/hub#hub-management');await selectHubLanguage(page, 'Español');
 const rows=page.locator('.hub-mobile-directory tbody tr');await expect(rows).toHaveCount(3);
 expect((await rows.first().locator('.hub-record-link').boundingBox()).y).toBeLessThan(844);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`${output}/directory-three-learners-es-390.png`,fullPage:true});
 expect(state.calls.some(row=>/trainer\/postulantes\//.test(row.path))).toBe(false);
});
