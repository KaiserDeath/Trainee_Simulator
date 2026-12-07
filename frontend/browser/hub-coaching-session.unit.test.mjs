import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoachingSession} from '../src/components/hub/coachingSession.js';

test('identity change drops private text and ignores the previous actor acknowledgement',()=>{
  const session=createCoachingSession();session.setActor('first');session.update('learner','body','Private synthetic draft');
  const command=session.begin('learner');session.setActor('second');
  assert.equal(session.acknowledge(command),false);
  assert.equal(session.getSnapshot().form.body,'');assert.equal(session.dirty(),false);
  session.fail(command,{response:{status:409,data:{error:{code:'HUB_REVISION_CONFLICT'}}}});
  assert.equal(session.getSnapshot().status,'clean');
});

test('HTTP 408 preserves the frozen command, prevents concurrent save and blocks edits until retry resolves',()=>{
  const session=createCoachingSession();session.setActor('actor');session.update('learner','body','Original');
  const command=session.begin('learner');assert.equal(session.begin('learner'),null);
  session.fail(command,{response:{status:408}});session.update('learner','body','Changed');
  assert.equal(session.getSnapshot().form.body,'Original');assert.equal(session.begin('learner'),command);
  assert.equal(Object.isFrozen(command.payload),true);session.acknowledge(command);assert.equal(session.dirty(),false);
});

test('returning to the exact saved baseline removes navigation protection',()=>{
  const session=createCoachingSession();session.setActor('actor');session.update('learner','body','Edit');assert.equal(session.dirty(),true);
  session.update('learner','body','');assert.equal(session.dirty(),false);
});
