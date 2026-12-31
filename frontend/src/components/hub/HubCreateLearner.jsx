import {useEffect,useRef,useState} from 'react';
import {createHubPostulante} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {HubFormError} from './HubUi';
import {hubFormError} from './hubFormError';

export default function HubCreateLearner({allowNewHire,onStart,onCreated,onClose}) {
  const {t} = useHubLocale();
  const [newAccount,setNewAccount]=useState({firstName:'',surname:'',newHire:false});
  const [formError,setFormError]=useState(null);
  const [busy,setBusy]=useState(false);
  const creationInput=useRef(null);
  useEffect(()=>{creationInput.current?.focus();},[]);
  async function create(event) {
    event.preventDefault();setBusy(true);setFormError(null);onStart?.();
    try {
      const {data}=await createHubPostulante(newAccount);
      setNewAccount({firstName:'',surname:'',newHire:false});
      await onCreated(data);
    } catch(error) {setFormError(hubFormError(error,'The Postulante could not be created.'));}
    finally {setBusy(false);}
  }
  return <form className="hub-account-form" onSubmit={create}><HubFormError error={formError} prefix="learner-create"/><label>{t("First name")}<input ref={creationInput} id="learner-create-firstName" aria-label={t("First name")} aria-invalid={Boolean(formError?.fields.firstName)} aria-describedby={formError?.fields.firstName?"learner-create-firstName-error":undefined} required maxLength={120} value={newAccount.firstName} onChange={(event) => setNewAccount((value) => ({ ...value, firstName: event.target.value }))} />{formError?.fields.firstName&&<span className="hub-field-error" id="learner-create-firstName-error">{t(formError.fields.firstName)}</span>}</label><label>{t("First surname")}<input id="learner-create-surname" aria-label={t("First surname")} aria-invalid={Boolean(formError?.fields.surname)} aria-describedby={formError?.fields.surname?"learner-create-surname-error":undefined} required maxLength={120} value={newAccount.surname} onChange={(event) => setNewAccount((value) => ({ ...value, surname: event.target.value }))} />{formError?.fields.surname&&<span className="hub-field-error" id="learner-create-surname-error">{t(formError.fields.surname)}</span>}</label>{allowNewHire&&<label className="hub-studio-checkbox"><input type="checkbox" checked={newAccount.newHire} onChange={event=>setNewAccount(value=>({...value,newHire:event.target.checked}))}/>{t('Assign new-hire training')}</label>}<button className="hub-primary-button" disabled={busy}>{t("Create Postulante")}</button><button type="button" onClick={onClose}>{t("Close")}</button></form>;
}
