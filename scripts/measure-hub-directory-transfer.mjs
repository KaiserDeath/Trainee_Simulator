import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {chromium} from '../frontend/node_modules/playwright/index.mjs';
const roots=[['baseline','frontend/.cache/a1-baseline/frontend/dist'],['current','frontend/dist']];
const report={baselineCommit:'e973be2',fixtureRows:1005,pageSize:50,measurement:'JSON response bodies only; excludes HTTP overhead and provider metering'};
const browser=await chromium.launch({headless:true});
try {
 for(const [label,directory] of roots){
  const root=path.resolve(directory);assert.ok(fs.existsSync(path.join(root,'index.html')));
  const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname;let file=path.resolve(root,'.'+decodeURIComponent(name));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())file=path.join(root,'index.html');res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
  const context=await browser.newContext(),page=await context.newPage();let count=0,bytes=0;
  await page.route('**/api/hub/**',route=>{
   const url=new URL(route.request().url()),p=url.pathname;let data={};
   if(p.endsWith('/context'))data={subject:{id:'actor',displayName:'Transfer fixture',roles:['TRAINER']}};
   if(p.endsWith('/trainer/postulantes'))data={postulantes:[]};
   if(p.endsWith('/staff/postulantes')){
    const offset=Number(url.searchParams.get('cursor')||0),end=Math.min(offset+50,1005);
    data={postulantes:Array.from({length:end-offset},(_,i)=>({id:`person-${offset+i}`,displayName:`Fixture person ${offset+i}`,username:`Fperson${offset+i}`,status:'active'})),page:{total:1005,nextCursor:end<1005?String(end):null}};
    count++;bytes+=Buffer.byteLength(JSON.stringify(data));
   }
   return route.fulfill({json:data});
  });
  try {
   await page.goto(base+'/hub#hub-coaching');await page.getByRole('button',{name:'Open coaching workspace',exact:true}).click();
   if(label==='baseline')await page.getByRole('combobox',{name:'Participant',exact:true}).waitFor();else await page.locator('[data-coaching-learner]').first().waitFor();
   report[label]={directoryRequests:count,jsonBytes:bytes};
  }finally{await context.close();await new Promise(resolve=>server.close(resolve));}
 }
 assert.equal(report.baseline.directoryRequests,21);assert.equal(report.current.directoryRequests,1);
 report.reductionPercent=Number((100*(1-report.current.jsonBytes/report.baseline.jsonBytes)).toFixed(2));
 fs.writeFileSync('outputs/ui-ux-refinement-2026-11-16/directory-transfer.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
