import { expect, test } from '@playwright/test';

test('the most recently opened eligible item resumes across browsers and course types', async ({browser, baseURL}) => {
  const assigned = {courseId:'course', moduleId:'module', activityId:'second'};
  const studio = {releaseId:'release', lessonId:'follow-up'};
  let target = null;
  const course = {
    courseId:'studio-course', releaseId:studio.releaseId, enrolmentId:'enrolled-studio',
    requiredLessons:2, completedRequired:0, completedLessons:[], studiedAt:'2026-12-07',
    document:{title:'Studio training',modules:[{id:'orientation',title:'Orientation',lessons:[
      {id:'introduction',title:'Introduction',body:'Begin here.'},
      {id:studio.lessonId,title:'Studio follow-up',body:'Continue here.'},
    ]}]},
  };

  async function openDevice() {
    const context = await browser.newContext({baseURL});
    await context.route('**/api/hub/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/context')) return route.fulfill({json:{subject:{id:'device-test',roles:['POSTULANTE']}}});
      if (url.pathname.endsWith('/auth/csrf')) return route.fulfill({json:{csrfToken:'resume-test'}});
      if (url.pathname.endsWith('/learning-resume')) {
        if (route.request().method() === 'PUT') {
          target = route.request().postDataJSON();
          return route.fulfill({status:204});
        }
        return route.fulfill({json:{target:target?.kind === 'studio' ? {...target,title:'Studio follow-up'} : target}});
      }
      if (url.pathname.endsWith('/learning-path')) return route.fulfill({json:{enrolments:[{
        id:'assigned-training',course:{id:assigned.courseId,title:'Assigned training'},modules:[{
          id:assigned.moduleId,title:'Assigned module',available:true,activities:[
            {id:'first',type:'article',title:'First activity',content:{paragraphs:['Begin here.']}},
            {id:assigned.activityId,type:'article',title:'Second activity',content:{paragraphs:['Continue here.']}},
          ],
        }],
      }]}});
      if (url.pathname.endsWith(`/studio/learning/${studio.releaseId}`) && route.request().method() === 'POST') {
        return route.fulfill({json:{enrolmentId:course.enrolmentId}});
      }
      if (url.pathname.includes('/studio/learning')) return route.fulfill({json:{courses:[course]}});
      return route.fulfill({json:{}});
    });
    return context.newPage();
  }

  const firstDevice = await openDevice();
  const secondDevice = await openDevice();
  try {
    await firstDevice.goto('/hub#/courses/course/modules/module?activity=second');
    await expect.poll(() => target).toEqual({kind:'module',...assigned});
    await secondDevice.goto('/hub');
    await secondDevice.getByRole('link',{name:'Resume learning',exact:true}).click();
    await expect(secondDevice.getByRole('heading',{name:'Second activity',exact:true})).toBeVisible();

    await secondDevice.goto('/hub#/studio/releases/release?lesson=follow-up');
    await expect.poll(() => target).toEqual({kind:'studio',...studio});
    await firstDevice.goto('/hub#/home');
    await firstDevice.getByRole('button',{name:'Resume: Studio training',exact:true}).click();
    await expect(firstDevice).toHaveURL(/studio\/releases\/release\?lesson=follow-up$/);
    await expect(firstDevice.getByRole('heading',{name:'Studio follow-up',exact:true})).toBeVisible();
  } finally {
    await firstDevice.context().close();
    await secondDevice.context().close();
  }
});
