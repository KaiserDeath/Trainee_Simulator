import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import {createHubMediaRouter} from '../../src/routes/hubMediaRoutes.js';
import {createHubMediaService} from '../../src/hub/hubMediaService.js';
import {normalizeMediaCaptions} from '../../src/hub/hubMediaCaptions.js';
import {validateInstruction} from '../../src/hub/hubWorkspaceService.js';

test('media mutations remain ADMIN-only while access still passes through entitlement checks',async()=>{
  const calls=[];const service=new Proxy({}, {get:(_,method)=>async()=>{calls.push(method);return {};}});
  const app=express();app.use(express.json());app.use((req,_res,next)=>{req.hubIdentity={subjectId:'verified',roles:[req.get('x-test-role')]};next();});app.use(createHubMediaRouter({service}));
  const server=http.createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
  try{
    for(const [role,method,path,status] of [['POSTULANTE','GET','/',403],['RRHH','GET','/',403],['TRAINER','POST','/uploads',403],['TRAINER','POST','/asset/approve',403],['ADMIN','POST','/uploads',200],['POSTULANTE','GET','/asset/access',200]]){
      assert.equal((await fetch(base+path,{method,headers:{'x-test-role':role}})).status,status);
    }
    assert.deepEqual(calls,['beginUpload','access']);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
test('private media is never signed before server entitlement succeeds',async()=>{
  let signed=false;const service=createHubMediaService({client:{async rpc(){return {error:{message:'HUB_ACCESS_DENIED'}};},storage:{from(){signed=true;assert.fail('Denied access reached the signer');}}}});
  await assert.rejects(()=>service.access({subjectId:'learner'},'10000000-0000-4000-8000-000000000001'),error=>error.statusCode===403);assert.equal(signed,false);
});
test('lesson media references are bounded UUIDs and cannot become arbitrary URLs',()=>{
  const id='10000000-0000-4000-8000-000000000001';assert.deepEqual(validateInstruction({title:'Lesson',instruction:{mediaAssetIds:[id,id]}}).instruction.mediaAssetIds,[id]);
  for(const mediaAssetIds of ['https://external.example/file',['https://external.example/file'],Array.from({length:21},()=>id)])assert.throws(()=>validateInstruction({title:'Lesson',instruction:{mediaAssetIds}}),error=>error.statusCode===400);
});

test('caption validation accepts ordinary English and Spanish WebVTT tracks',()=>{
  const en='WEBVTT\n\n1\n00:00.000 --> 00:01.000 align:start\nCheck the account.\n';
  const es='WEBVTT\n\nNOTE Sample Spanish track\n\n00:00:00.000 --> 00:00:01.000\nComprueba la cuenta.\n';
  assert.deepEqual(normalizeMediaCaptions({en:`\uFEFF${en.replaceAll('\n','\r\n')}`,es},'video/mp4'),{en,es});
  assert.deepEqual(normalizeMediaCaptions(undefined,'video/webm'),{});
});

test('caption validation rejects malformed timing, unsupported languages, and captions on other media',()=>{
  const cue='WEBVTT\n\n00:00.000 --> 00:01.000\nCheck the account.\n';
  for(const captions of [{en:'Not a WebVTT file'},{en:cue.replace('00:01.000','00:00.000')},{en:cue+'x'.repeat(30001)},{fr:cue},{en:2}]){
    assert.throws(()=>normalizeMediaCaptions(captions,'video/webm'),error=>error.statusCode===400);
  }
  assert.throws(()=>normalizeMediaCaptions({en:cue},'application/pdf'),error=>error.statusCode===400);
});

test('cached upload registration cannot reach the signer after authoritative expiry',async()=>{
  const client={async rpc(name){if(name==='hub_require_active_role')return {data:'author'};if(name==='hub_media_command')return {data:{id:'old-registration',status:'awaiting_upload'}};assert.equal(name,'hub_media_upload_grant');return {error:{message:'HUB_MEDIA_UPLOAD_EXPIRED'}};},storage:{from(){assert.fail('Expired registration reached Storage signer');}}};
  await assert.rejects(()=>createHubMediaService({client}).beginUpload({subjectId:'author'},{size:1,idempotencyKey:'original-upload'}),error=>error.statusCode===410);
});

test('delayed signed-upload token cannot outlive the database cleanup grace',async()=>{
  const token=`unused.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+7200})).toString('base64url')}.unused`;
  const client={async rpc(name){if(name==='hub_require_active_role')return {data:'author'};return {data:{id:'asset',status:'awaiting_upload',bucket:'private',object_path:'asset.png',upload_valid_until:new Date(Date.now()+60000).toISOString()}};},storage:{from(){return {async createSignedUploadUrl(){return {data:{token,signedUrl:'never-return-this-link'}};}};}}};
  await assert.rejects(()=>createHubMediaService({client}).beginUpload({subjectId:'author'},{size:1,idempotencyKey:'delayed-upload'}),error=>error.statusCode===503);
});
