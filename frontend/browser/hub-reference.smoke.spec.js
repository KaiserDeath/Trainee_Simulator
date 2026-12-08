import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { selectHubLanguage } from './hubProfileControls.js';

test('lab reference search stays in the workspace and only shows authorized translated lessons', async ({page}) => {
  const dialogs = [];
  page.on('dialog', async dialog => {
    dialogs.push(dialog.type());
    await dialog.accept();
  });
  const enrolments = [{id:'enrolment',course:{id:'course',title:'Operations'},modules:[
    {id:'practice',title:'Practice',available:true,activities:[{
      id:'lab',title:'Review a balance',type:'focused_practice',
      content:{surface:'balance',instructions:['Read the balance.'],validationSecret:'internal-token'},
    }]},
    {id:'reference',title:'Before using the lab',available:true,activities:[{
      id:'verification',title:'Identity verification',type:'article',content:{keyPoints:['Check the assigned licence.']},
      displayTranslation:{es:{'Identity verification':'Verificación de identidad','Check the assigned licence.':'Comprueba la licencia asignada.'}},
    }]},
    {id:'later',title:'Later material',available:false,prerequisiteModuleIds:['practice'],activities:[{
      id:'hidden',title:'Restricted lesson',type:'article',content:{keyPoints:['Unlock-only material.']},
    }]},
  ]}];
  await page.route('**/api/hub/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/context')) return route.fulfill({json:{subject:{id:'learner',roles:['POSTULANTE']}}});
    if (path.endsWith('/learning-path')) return route.fulfill({json:{enrolments}});
    if (path.endsWith('/auth/csrf')) return route.fulfill({json:{csrfToken:'fixture'}});
    return route.fulfill({json:{}});
  });

  await page.setViewportSize({width:320,height:850});
  await page.goto('/hub#/courses/course/modules/practice?activity=lab');
  await expect(page.getByRole('region',{name:'Practice workspace'})).toBeVisible();
  await page.getByText('Lab briefing',{exact:true}).click();
  const panel = page.locator('[data-learning-reference]');
  await panel.locator('summary').focus();
  await page.keyboard.press('Enter');
  const englishSearch = panel.getByRole('searchbox',{name:'Search lessons and key points'});
  await expect(englishSearch).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(englishSearch).toBeFocused();

  await selectHubLanguage(page,'Español');
  const search = panel.getByRole('searchbox',{name:'Buscar lecciones y puntos clave'});
  await search.fill('unlock-only');
  await expect(panel.getByRole('status')).toContainText('No se encontraron referencias');
  await search.fill('internal-token');
  await expect(panel.getByRole('status')).toContainText('No se encontraron referencias');
  await search.fill('verificacion licencia');
  await expect(panel.getByText('Comprueba la licencia asignada.',{exact:true})).toBeVisible();
  const axe = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  expect(axe.violations.map(({id,nodes})=>[id,nodes.map(node=>node.target)])).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await panel.getByRole('link',{name:'Verificación de identidad',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Verificación de identidad',exact:true})).toBeVisible();
  expect(dialogs).toEqual([]);
});

test('Studio reference indexes lesson notes and leaves quiz content outside search', async ({page}) => {
  const courses = [{releaseId:'release',enrolmentId:'enrolled',completedLessons:[],document:{title:'Orientation',modules:[
    {id:'intro',title:'Getting started',lessons:[
      {id:'welcome',title:'Welcome',body:'Start here.',question:'What is a task?',options:['unique-quiz-option','Another choice']},
      {id:'verification',title:'Verification',body:'## Licence check\n\n- Confirm the **account status**.'},
    ]},
  ]}}];
  await page.route('**/api/hub/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/context')) return route.fulfill({json:{subject:{id:'learner',roles:['POSTULANTE']}}});
    if (path.endsWith('/studio/learning/release')) return route.fulfill({json:{courses}});
    if (path.endsWith('/auth/csrf')) return route.fulfill({json:{csrfToken:'fixture'}});
    return route.fulfill({json:{enrolments:[]}});
  });

  await page.goto('/hub#/studio/releases/release?lesson=welcome');
  const panel = page.locator('[data-learning-reference]');
  await panel.getByText('Course reference',{exact:true}).click();
  const search = panel.getByRole('searchbox',{name:'Search lessons and key points'});
  await search.fill('unique-quiz-option');
  await expect(panel.getByRole('status')).toContainText('No matching references');
  await search.fill('account status');
  await expect(panel.getByText('Confirm the account status.',{exact:true})).toBeVisible();
  await panel.getByRole('link',{name:'Verification',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Verification',exact:true})).toBeFocused();
});
