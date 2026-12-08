import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import { selectHubLanguage } from './hubProfileControls.js';

const english = 'WEBVTT\n\n00:00.000 --> 00:01.000\nReview the account.\n';
const spanish = 'WEBVTT\n\n00:00.000 --> 00:01.000\nRevisa la cuenta.\n';

test('a media author submits caption files alongside the video and transcript', async ({page}) => {
  let registration;
  await page.route('**/api/hub/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/context')) return route.fulfill({json:{subject:{id:'author',roles:['ADMIN']}}});
    if (url.pathname.endsWith('/auth/csrf')) return route.fulfill({json:{csrfToken:'fixture'}});
    if (url.pathname.endsWith('/media')) return route.fulfill({json:{assets:[]}});
    if (url.pathname.endsWith('/media/uploads')) {
      registration = route.request().postDataJSON();
      return route.fulfill({json:{asset:{id:'captioned-video'},uploadUrl:`${url.origin}/fixture-video-upload`}});
    }
    return route.fulfill({json:{}});
  });
  await page.route('**/fixture-video-upload', route=>route.fulfill({status:200}));

  await page.goto('/hub');
  await page.getByRole('link',{name:'Assets',exact:true}).click();
  await page.getByLabel('Resource code',{exact:true}).fill('balance-practice');
  await page.getByLabel('Asset title',{exact:true}).fill('Captioned balance walkthrough');
  await page.getByLabel('Training file (25 MB maximum)',{exact:true}).setInputFiles({name:'walkthrough.webm',mimeType:'video/webm',buffer:Buffer.from('video fixture')});
  await page.getByLabel('Transcript for video',{exact:true}).fill('Review the account.');
  await page.getByLabel('English captions (.vtt)',{exact:true}).setInputFiles({name:'english.vtt',mimeType:'text/vtt',buffer:Buffer.from(english)});
  await page.getByLabel('Spanish captions (.vtt)',{exact:true}).setInputFiles({name:'spanish.vtt',mimeType:'text/vtt',buffer:Buffer.from(spanish)});
  await page.getByLabel('Source and approval reference',{exact:true}).fill('Approved training media fixture');
  await page.getByRole('button',{name:'Upload private asset',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'File stored privately.'})).toBeVisible();
  expect(registration).toMatchObject({mimeType:'video/webm',transcript:'Review the account.',captions:{en:english,es:spanish}});
});

test('a Studio learner can load native Spanish captions and read the transcript', async ({page}) => {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const drawing = canvas.getContext('2d');
    const stream = canvas.captureStream(6);
    const recorder = new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
    const chunks = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const stopped = new Promise(resolve => {recorder.onstop = resolve;});
    const frames = setInterval(() => {drawing.fillStyle='#362c81';drawing.fillRect(0,0,16,16);},110);
    try {
      recorder.start();
      await new Promise(resolve => setTimeout(resolve,800));
      recorder.stop();
      await stopped;
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    } finally {
      clearInterval(frames);
      stream.getTracks().forEach(track => track.stop());
    }
  });
  const url = 'https://fixture.supabase.co/storage/v1/object/sign/private/practice.webm';
  const courses=[{releaseId:'release',enrolmentId:'enrolled',completedLessons:[],document:{title:'Orientation',modules:[{
    id:'intro',title:'Getting started',lessons:[{id:'watch',title:'Watch the walkthrough',body:'Watch the assigned video.',assetId:'captioned-video'}],
  }]}}];
  await page.route(url, route=>route.fulfill({contentType:'video/webm',body:Buffer.from(bytes)}));
  await page.route('**/api/hub/**', route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/context'))return route.fulfill({json:{subject:{id:'learner',roles:['POSTULANTE']}}});
    if(path.endsWith('/auth/csrf'))return route.fulfill({json:{csrfToken:'fixture'}});
    if(path.endsWith('/studio/learning/release'))return route.fulfill({json:{courses}});
    if(path.endsWith('/media/captioned-video/access'))return route.fulfill({json:{url,asset:{
      id:'captioned-video',title:'Balance walkthrough',mimeType:'video/webm',version:1,fileName:'practice.webm',
      transcript:'Review the account.',captions:[{locale:'en',vtt:english},{locale:'es',vtt:spanish}],
    }}});
    return route.fulfill({json:{enrolments:[]}});
  });
  await page.setViewportSize({width:320,height:850});
  await page.goto('/hub#/studio/releases/release?lesson=watch');
  await selectHubLanguage(page,'Español');
  await page.locator('.hub-media-item button').click();
  const video=page.locator('video');
  const spanishTrack=video.locator('track[srclang="es"][kind="captions"]');
  await expect(spanishTrack).toHaveAttribute('default','');
  await expect(spanishTrack).toHaveAttribute('label','Subtítulos en español');
  await expect.poll(()=>spanishTrack.evaluate(track=>track.track.cues?.[0]?.text)).toBe('Revisa la cuenta.');
  await expect.poll(()=>video.evaluate(element=>element.readyState)).toBeGreaterThan(0);
  const firstUrl=await spanishTrack.getAttribute('src');
  await page.getByText('Transcripción',{exact:true}).click();
  await expect(page.getByText('Review the account.',{exact:true})).toBeVisible();
  await page.locator('.hub-media-item button').click();
  await expect(spanishTrack).not.toHaveAttribute('src',firstUrl);
  await expect.poll(()=>spanishTrack.evaluate(track=>track.track.cues?.[0]?.text)).toBe('Revisa la cuenta.');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
