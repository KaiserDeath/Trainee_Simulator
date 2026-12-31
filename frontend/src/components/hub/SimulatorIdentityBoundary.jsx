import { useHubLocale } from "../../i18n/HubLocaleContext";
import { useEffect,useState } from 'react';
import { getHubContext } from '../../api/client';
import { HubLanguageSwitch } from '../../i18n/HubLanguageProvider';

export default function SimulatorIdentityBoundary({children}){
  const { t, setIdentity } = useHubLocale();
  const [state,setState]=useState({loading:true});
  useEffect(()=>{
    let active=true;
    getHubContext().then(response=>{
      if(!active)return;
      const identity=response.data.subject;
      setIdentity(identity);
      setState({identity,loading:false});
    })
      .catch(()=>{if(active)setState({loading:false});});
    return()=>{active=false;};
  },[setIdentity]);
  if(state.loading)return <main className="hub-state-page"><p role="status">{t("Checking your training identity…")}</p></main>;
  if(state.identity?.mustChangePassword)return <main className="hub-state-page"><HubLanguageSwitch/><p>{t("Change your temporary password before continuing.")}</p><a href="/hub">{t("Open Training Hub")}</a></main>;
  if(!state.identity?.roles?.includes('POSTULANTE'))return <main className="hub-state-page"><HubLanguageSwitch/><h1>{state.identity?t("This workspace requires a different role"):t("Sign in to continue")}</h1><p>{state.identity?.roles?.includes('TRAINER')?t("Learners practice here. Trainers review sessions and change simulator settings in the Training Hub."):t("Use your Training Hub account to access this workspace.")}</p><a href={state.identity?.roles?.includes('TRAINER')?'/hub#hub-simulator':'/hub'}>{t("Open Training Hub")}</a></main>;
  return typeof children==='function'?children(state.identity):children;
}
