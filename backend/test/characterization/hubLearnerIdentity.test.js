import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupabaseHubRepository} from '../../src/hub/supabaseHubRepository.js';
import {buildHubUsername} from '../../src/auth/hubAccountService.js';

test('selected learner projection follows visibility and keeps duplicate names and nullable usernames distinct',async()=>{
 let allowed=true;const selected=[];
 const rows={a:{id:'a',display_name:'Same Name',username:'Aname',status:'active'},b:{id:'b',display_name:'Same Name',username:null,status:'deactivated'}};
 const client={from(table){let key,value,projection;const chain={select(fields){projection=fields;return chain;},eq(k,v){key=k;value=v;return chain;},order(){return Promise.resolve({data:[]});},async maybeSingle(){if(key==='external_subject_reference')return {data:{id:'actor'}};selected.push({value,projection});return {data:rows[value]};}};assert.ok(['hub_identities','hub_enrolments'].includes(table));return chain;}};
 const repository=createSupabaseHubRepository({client,trainerVisibilityResolver:{async canViewLearner(){return allowed;}}});
 const get=id=>repository.getTrainerLearner({identity:{subjectId:'trainer'},learnerIdentityId:id});
 assert.deepEqual(await get('a'),{id:'a',displayName:'Same Name',username:'Aname',status:'active',enrolments:[]});
 assert.equal((await get('b')).username,null);assert.equal(selected.length,2);
 allowed=false;assert.equal(await get('a'),null);assert.equal(selected.length,2,'no private projection before permission');
});
test('username validation exposes stable field codes without changing generic message contract',()=>{
 for(const [first,last,field,code] of [['','Perez','firstName','NAME_REQUIRED'],['Ana','!!!','surname','USERNAME_CHARACTERS'],['Ana','x'.repeat(65),'surname','USERNAME_LENGTH']]){
 assert.throws(()=>buildHubUsername(first,last),error=>error.code==='HUB_VALIDATION_ERROR'&&error.details.fieldErrors[field]===code&&Boolean(error.message));
 }
});
