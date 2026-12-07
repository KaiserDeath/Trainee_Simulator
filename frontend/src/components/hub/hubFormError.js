import {hubServerMessage} from '../../i18n/hubLocale';
const fieldCopy={NAME_REQUIRED:'Enter a name of 1–120 characters.',USERNAME_CHARACTERS:'Use a name containing letters or numbers for the username.',USERNAME_LENGTH:'Shorten the surname so the username fits within 64 characters.'};
export function hubFormError(error,fallback) {
  const fields={};
  for(const field of ['firstName','surname']) {
    const code=error?.response?.data?.error?.details?.fieldErrors?.[field];
    if(fieldCopy[code])fields[field]=fieldCopy[code];
  }
  return {fields,message:hubServerMessage(error?.response?.data?.error?.message,{key:fallback})};
}
