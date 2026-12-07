export const blankCoachingForm = Object.freeze({noteId:null, attemptId:'', expectedRevision:0, body:'', status:'open', verificationAttemptId:''});

// One private editor per authenticated Hub session. Never serialized.
export function createCoachingSession() {
  let state = {actorId:null, learnerId:null, form:blankCoachingForm, baseline:blankCoachingForm, status:'clean', command:null};
  const listeners = new Set();
  const publish = next => { state = next; listeners.forEach(listener => listener()); };
  const dirty = () => Boolean(state.command) || JSON.stringify(state.form) !== JSON.stringify(state.baseline);
  return {
    getSnapshot: () => state,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    dirty,
    setActor(actorId) { if (actorId !== state.actorId) publish({actorId, learnerId:null, form:blankCoachingForm, baseline:blankCoachingForm, status:'clean', command:null}); },
    clear() { publish({...state, learnerId:null, form:blankCoachingForm, baseline:blankCoachingForm, status:'clean', command:null}); },
    edit(learnerId, form) { publish({...state, learnerId, form, baseline:form, status:'clean', command:null}); },
    update(learnerId, key, value) {
      if (state.command) return;
      const form = state.learnerId === learnerId ? state.form : blankCoachingForm;
      publish({...state, learnerId, form:{...form,[key]:value}, baseline:state.learnerId === learnerId ? state.baseline : blankCoachingForm, status:state.status==='conflict'?'conflict':'dirty'});
    },
    begin(learnerId) {
      if (['saving','conflict'].includes(state.status) || state.learnerId !== learnerId) return null;
      const command = state.command || Object.freeze({learnerId, actorId:state.actorId, payload:Object.freeze({...state.form,idempotencyKey:crypto.randomUUID()})});
      publish({...state, command, status:'saving'});
      return command;
    },
    acknowledge(command) { if(state.command !== command) return false; publish({...state, form:blankCoachingForm, baseline:blankCoachingForm, command:null, status:'saved'}); return true; },
    fail(command, error) {
      if(state.command !== command) return;
      const code = error?.response?.data?.error?.code;
      const status = error?.response?.status;
      // A gateway timeout (including HTTP 408) cannot establish rollback.
      const known = [400,401,403,404,409,410,422].includes(status);
      publish({...state, command:known ? null : command, status:code === 'HUB_REVISION_CONFLICT' ? 'conflict' : known ? 'dirty' : 'unknown'});
    },
  };
}
