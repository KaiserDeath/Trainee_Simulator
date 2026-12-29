import { openHubProfile, selectHubLanguage } from './hubProfileControls.js';
import AxeBuilder from '@axe-core/playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {test,expect} from '@playwright/test';
mkdirSync(new URL('../../outputs/ui-ux-a1-2026-11-16/',import.meta.url),{recursive:true});
const json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
const learner={id:'learner-1',username:'Alearner',displayName:'Ada Learner',status:'active',roles:['POSTULANTE'],enrolments:[]};
async function fixture(page,role='TRAINER'){
 const calls=[];
 await page.route('**/api/hub/**',route=>{const url=new URL(route.request().url()),path=url.pathname;calls.push(path+url.search);
 if(path.endsWith('/context'))return json(route,{subject:{id:'actor',displayName:'Staff member',roles:[role]}});
 if(path.endsWith('/csrf'))return json(route,{csrfToken:'fixture'});
 if(path.endsWith('/learning-path'))return json(route,{enrolments:[]});
 if(path.endsWith('/scored-evaluations'))return json(route,{evaluations:[{id:'eval',title:'Checkpoint',attempts:[{id:'attempt',attempt_in_set:1,status:'scored',score:100}]}]});
 if(path.endsWith('/trainer/postulantes/learner-1'))return json(route,{postulante:learner});
 if(path.endsWith('/staff/postulantes')||path.endsWith('/trainer/postulantes'))return json(route,{postulantes:url.searchParams.get('search')==='missing'?[]:[learner],page:{total:url.searchParams.get('search')==='missing'?0:1,nextCursor:null,retrievedAt:'2026-11-08T12:00:00Z'}});
 if(path.endsWith('/staff/courses'))return json(route,{courses:[]});
 if(path.endsWith('/assessment/settings'))return json(route,{settings:{operation_types:[]}});
 if(path.endsWith('/assessment/report'))return json(route,{attempts:[],statistics:{}});
 if(path.endsWith('/notes'))return json(route,{notes:[],nextCursor:null});
 if(path.endsWith('/evidence'))return json(route,{attempts:[]});
 return json(route,{});
 });return calls;
}

test('draft survives same-learner Back and canceled directory Back; discard preserves history',async({page})=>{
 await fixture(page);await page.goto('/hub#hub-management');
 await page.getByRole('link',{name:'Ada Learner',exact:true}).click();
 await page.getByRole('link',{name:'Coaching',exact:true}).last().click();
 await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Synthetic private draft');
 const length=await page.evaluate(()=>history.length);
 await page.goBack();await expect(page).toHaveURL(/evaluations$/);
 await page.evaluate(()=>history.back());
 await expect(page.getByRole('dialog')).toBeVisible();await expect(page).toHaveURL(/evaluations$/);
 await page.getByRole('button',{name:'Stay',exact:true}).click();
 await page.goForward();await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveValue('Synthetic private draft');
 await page.getByRole('button',{name:'Learners',exact:true}).click();
 await page.getByRole('button',{name:'Discard draft'}).click();
 await expect(page).toHaveURL(/hub-management$/);
 await page.getByRole('link',{name:'Ada Learner',exact:true}).click();
 await page.getByRole('link',{name:'Coaching',exact:true}).last().click();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveValue('');
 expect(await page.evaluate(()=>history.length)).toBe(length+3);
});

test('legacy unowned entries and repeated Back restore URL and editor without history growth',async({page})=>{
 await page.addInitScript(()=>{if(location.pathname==='/hub'){history.replaceState(null,'','#hub-management');history.pushState(null,'','#hub-home');history.pushState(null,'','#hub-detail/learner-1/coaching');}});
 await fixture(page);await page.goto('/hub');
 await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Legacy entry draft');
 const length=await page.evaluate(()=>history.length);
 await page.evaluate(()=>history.back());await expect(page.getByRole('dialog')).toBeVisible();
 await page.evaluate(()=>history.back());
 await expect(page).toHaveURL(/coaching$/);
 await page.getByRole('button',{name:'Stay',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveValue('Legacy entry draft');
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toBeFocused();
 expect(await page.evaluate(()=>history.length)).toBe(length);
 await page.evaluate(()=>history.back());await page.getByRole('button',{name:'Discard draft'}).click();
 await expect(page).toHaveURL(/hub-home$/);
 expect(await page.evaluate(()=>history.length)).toBe(length);
});

test('real coaching retry and detail refresh preserve text and never write',async({page})=>{
 const calls=await fixture(page);let failing=true,reads=0,writes=0;
 await page.route('**/api/hub/**/notes',route=>{if(route.request().method()==='POST'){writes++;return json(route,{});}reads++;return json(route,failing?{error:{message:'outage'}}:{notes:[],nextCursor:null},failing?503:200);});
 await page.goto('/hub#hub-detail/learner-1/coaching');
 await expect(page.getByRole('button',{name:'Retry coaching',exact:true})).toBeEnabled();
 await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Keep this through retry');
 const before=reads,evidenceBefore=calls.filter(path=>path.endsWith('/evidence')).length;failing=false;
 await page.getByRole('button',{name:'Retry coaching',exact:true}).click();
 await expect(page.getByText('No saved coaching notes.',{exact:true})).toBeVisible();expect(reads).toBe(before+1);
 expect(calls.filter(path=>path.endsWith('/evidence')).length).toBe(evidenceBefore+1);
 writeFileSync(new URL('../../outputs/ui-ux-a1-2026-11-16/retry-requests.json',import.meta.url),JSON.stringify({
  fixture:'synthetic empty coaching',notesReadsBefore:before,notesReadsAfter:reads,
  evidenceReadsBefore:evidenceBefore,evidenceReadsAfter:evidenceBefore+1,writes,
  retryResponseBodyBytes:new TextEncoder().encode(JSON.stringify({notes:[],nextCursor:null})+JSON.stringify({attempts:[]})).length,
  scope:'One deliberate retry; JSON body bytes only, excluding headers and transport. Not provider egress.',
 },null,2)+'\n');
 await page.getByRole('button',{name:'Update coaching',exact:true}).click();
 await expect.poll(()=>reads).toBe(before+2);
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveValue('Keep this through retry');expect(writes).toBe(0);
});

test('acknowledged save stays saved when subsequent history read fails',async({page})=>{
 await fixture(page);let saved=false,writes=0;
 await page.route('**/api/hub/**/notes',route=>{if(route.request().method()==='POST'){writes++;saved=true;return json(route,{note:{id:'note'},revision:{revision:1}});}return json(route,saved?{error:{message:'outage'}}:{notes:[],nextCursor:null},saved?503:200);});
 await page.goto('/hub#hub-detail/learner-1/coaching');await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Acknowledged write');
 await page.getByRole('button',{name:'Save private note',exact:true}).click();
 await expect(page.getByText('Private note saved.',{exact:true})).toBeVisible();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveValue('');
 await page.getByRole('button',{name:'Retry coaching',exact:true}).click();expect(writes).toBe(1);
 await page.getByRole('button',{name:'Learners',exact:true}).click();await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('ambiguous write freezes command and retries the same key and payload',async({page})=>{
 await fixture(page);const commands=[];
 await page.route('**/api/hub/**/notes',route=>{if(route.request().method()==='POST'){commands.push(route.request().postDataJSON());return commands.length===1?route.abort('failed'):json(route,{note:{id:'note'},revision:{revision:1}});}return json(route,{notes:[],nextCursor:null});});
 await page.goto('/hub#hub-detail/learner-1/coaching');await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Uncertain command');
 await page.getByRole('button',{name:'Save private note',exact:true}).click();
 await expect(page.getByRole('button',{name:'Retry same save',exact:true})).toBeEnabled();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Retry same save',exact:true}).click();
 await expect(page.getByText('Private note saved.',{exact:true})).toBeVisible();expect(commands).toHaveLength(2);expect(commands[1]).toEqual(commands[0]);
});

test('revoked access removes private draft UI immediately',async({page})=>{
 await fixture(page);await page.goto('/hub#hub-detail/learner-1/coaching');await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Private text');
 await page.route('**/api/hub/**/notes',route=>json(route,{error:{message:'denied'}},403));
 await page.getByRole('button',{name:'Update coaching',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveCount(0);await expect(page.getByRole('heading',{name:'Hub access unavailable'})).toBeVisible();
});


test('Forward to another workspace is guarded and preserves history on Stay',async({page})=>{
 await fixture(page);await page.goto('/hub#hub-detail/learner-1/coaching');
 await page.getByRole('link',{name:'Learners',exact:true}).click();await page.goBack();
 await page.getByRole('textbox',{name:'Coaching note',exact:true}).fill('Forward draft');
 const length=await page.evaluate(()=>history.length);
 await page.evaluate(()=>history.forward());await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page).toHaveURL(/coaching$/);await page.getByRole('button',{name:'Stay',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveValue('Forward draft');
 await page.evaluate(()=>history.forward());await page.getByRole('button',{name:'Discard draft'}).click();
 await expect(page).toHaveURL(/hub-management$/);expect(await page.evaluate(()=>history.length)).toBe(length);
});

test('workspace switch and logout protect text; canceled external exit and reload retain it',async({page})=>{
 await fixture(page);await page.route('**/api/hub/context',r=>json(r,{subject:{id:'actor',displayName:'Staff member',roles:['TRAINER','ADMIN']}}));
 await page.goto('/hub#hub-detail/learner-1/coaching');
 await page.getByRole('combobox',{name:'Workspace',exact:true}).selectOption('TRAINER');
 await page.evaluate(()=>{location.hash='#hub-detail/learner-1/coaching';});
 const input=page.getByRole('textbox',{name:'Coaching note',exact:true});await input.fill('Protected exit');
 await page.getByRole('combobox',{name:'Workspace',exact:true}).selectOption('ADMIN');await page.getByRole('button',{name:'Stay',exact:true}).click();
 await expect(page.getByRole('combobox',{name:'Workspace',exact:true})).toHaveValue('TRAINER');
 await openHubProfile(page);await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.getByRole('button',{name:'Stay',exact:true}).click();
 await page.getByRole('link',{name:'Simulator',exact:true}).click();await page.getByRole('button',{name:'Stay',exact:true}).click();
 const reloadDialog=page.waitForEvent('dialog');void page.evaluate(()=>location.reload()).catch(()=>{});await (await reloadDialog).dismiss();
 await expect(input).toHaveValue('Protected exit');
 await input.fill('');await page.getByRole('button',{name:'Learners',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('revision conflict retains local text until explicit replacement with latest revision',async({page})=>{
 await fixture(page);let revision=1;
 const note=()=>({id:'note',attempt_id:null,retention_until:'2028-11-16T12:00:00Z',revisions:[{id:'revision',revision,status:'open',body:'Server version '+revision,created_at:'2026-11-16T12:00:00Z'}]});
 await page.route('**/api/hub/**/notes',route=>{
  if(route.request().method()==='POST'){revision=2;return json(route,{error:{code:'HUB_REVISION_CONFLICT',message:'This note changed. Reload its latest revision before saving.'}},409);}
  return json(route,{notes:[note()],nextCursor:null});
 });
 await page.goto('/hub#hub-detail/learner-1/coaching');await page.getByRole('button',{name:'Add revision'}).click();
 const input=page.getByRole('textbox',{name:'Coaching note',exact:true});await input.fill('Local revision');
 await page.getByRole('button',{name:'Save private note',exact:true}).click();await expect(page.getByRole('button',{name:'Save private note',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Update coaching',exact:true}).click();await expect(page.getByText('Server version 2').first()).toBeVisible();await expect(input).toHaveValue('Local revision');
 await page.getByRole('button',{name:'Add revision'}).click();await page.getByRole('button',{name:'Stay',exact:true}).click();await expect(input).toHaveValue('Local revision');
 await page.getByRole('button',{name:'Add revision'}).click();await page.getByRole('button',{name:'Discard draft'}).click();await expect(input).toHaveValue('Server version 2');
});

test('older browser fails closed for editing while keeping coaching reads available',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined,configurable:true}));
 await fixture(page);await page.goto('/hub#hub-detail/learner-1/coaching');
 await expect(page.getByText('Update your browser to edit coaching notes safely. Saved notes are still available to read.')).toBeVisible();
 await expect(page.getByRole('textbox',{name:'Coaching note',exact:true})).toHaveCount(0);
 await expect(page.getByText('No saved coaching notes.',{exact:true})).toBeVisible();
});

for(const role of ['TRAINER','RRHH'])test(`${role} late coaching reads cannot replace the newly selected learner`,async({page})=>{
 await fixture(page,role);
 await page.route('**/api/hub/staff/postulantes*',route=>json(route,{postulantes:[learner,{...learner,id:'learner-2',displayName:'Second learner'}],page:{nextCursor:null}}));
 let release,started=false;
 const delayed=new Promise(resolve=>{release=resolve;});
 await page.route('**/api/hub/workspace/postulantes/learner-1/notes',async route=>{
  started=true;await delayed;
  return json(route,{notes:[{id:'old-note',retention_until:'2028-01-01',revisions:[{id:'r',revision:1,body:'First learner private history',status:'open',created_at:'2026-01-01'}]}],nextCursor:null});
 });
 if(role==='RRHH'){
  await page.goto('/hub#hub-coaching');await page.getByRole('button',{name:'Open coaching workspace'}).click();
  await page.locator('[data-coaching-learner="learner-1"]').click();await expect.poll(()=>started).toBe(true);
  await page.getByRole('button',{name:'Back to learners'}).click();
  await page.locator('[data-coaching-learner="learner-2"]').click();
 }else{
  await page.goto('/hub#hub-detail/learner-1/coaching');await expect.poll(()=>started).toBe(true);
  await page.evaluate(()=>{location.hash='#hub-detail/learner-2/coaching';});
 }
 release();
 await expect(page.getByText('No saved coaching notes.',{exact:true})).toBeVisible();
 await expect(page.getByText('First learner private history',{exact:true})).toHaveCount(0);
 await expect(page).toHaveURL(/learner-2\/coaching$/);
});

test('browser Back to an external document uses the native unload warning',async({page})=>{
 await page.route('**/outside-fixture',r=>r.fulfill({contentType:'text/html',body:'<h1>Outside fixture</h1>'}));
 await fixture(page);await page.goto('/outside-fixture');await page.goto('/hub#hub-detail/learner-1/coaching');
 const input=page.getByRole('textbox',{name:'Coaching note',exact:true});await input.fill('External back draft');
 const dialog=page.waitForEvent('dialog');void page.evaluate(()=>history.back()).catch(()=>{});
 const warning=await dialog;expect(warning.type()).toBe('beforeunload');await warning.dismiss();
 await expect(input).toHaveValue('External back draft');await expect(page).toHaveURL(/coaching$/);
});

test('a malformed same-learner route cannot bypass draft protection',async({page})=>{
 await fixture(page);await page.goto('/hub#hub-detail/learner-1/coaching');
 const input=page.getByRole('textbox',{name:'Coaching note',exact:true});await input.fill('Guard invalid destinations');
 await page.evaluate(()=>{location.hash='#hub-detail/learner-1/not-a-tab';});
 await expect(page.getByRole('dialog')).toBeVisible();await expect(page).toHaveURL(/coaching$/);
 await page.getByRole('button',{name:'Stay',exact:true}).click();await expect(input).toHaveValue('Guard invalid destinations');
});


test('rapid history jumps, keyboard dialog and bilingual mobile visual checks',async({page})=>{
 await fixture(page);await page.goto('/hub#hub-management');
 await page.getByRole('link',{name:'Today',exact:true}).click();
 await page.evaluate(()=>{location.hash='#hub-detail/learner-1/coaching';});
 const input=page.getByRole('textbox',{name:'Coaching note',exact:true});await input.fill('Synthetic review note');
 const length=await page.evaluate(()=>history.length);
 await page.evaluate(()=>{history.go(-2);history.back();});
 await expect(page.getByRole('dialog')).toBeVisible();await expect(page).toHaveURL(/coaching$/);
 await expect(page.getByRole('button',{name:'Stay',exact:true})).toBeFocused();
 await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'Discard draft'})).toBeFocused();
 await page.keyboard.press('Escape');await expect(input).toHaveValue('Synthetic review note');await expect(input).toBeFocused();
 expect(await page.evaluate(()=>history.length)).toBe(length);
 for(const language of ['English','Español']){
  await selectHubLanguage(page,language);
  for(const width of [390,1280]){
   await page.setViewportSize({width,height:900});
   await page.locator('.hub-learner-detail > button').first().click();
   const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();expect(result.violations).toEqual([]);
   await page.screenshot({path:`../outputs/ui-ux-a1-2026-11-16/dialog-${language==='English'?'en':'es'}-${width}.png`});
   await page.keyboard.press('Escape');
  }
 }
});
