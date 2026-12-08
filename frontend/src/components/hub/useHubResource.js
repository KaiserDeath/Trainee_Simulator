import {useCallback,useEffect,useRef,useState} from 'react';

// Explicit, scoped reads only. No cache, polling, or write retry.
export function useHubResource(key,load,active=true) {
  const [state,setState]=useState({key,data:null,error:false,busy:active,retrievedAt:null});
  const generation=useRef(0);
  const refresh=useCallback(async()=>{
    const current=++generation.current;
    setState(previous=>({...previous,key,data:previous.key===key?previous.data:null,error:false,busy:true,retrievedAt:previous.key===key?previous.retrievedAt:null}));
    try {
      const response=await load();
      if(current!==generation.current)return null;
      setState({key,data:response.data,error:false,busy:false,retrievedAt:new Date().toISOString()});
      return response.data;
    } catch {
      if(current===generation.current)setState(previous=>({...previous,error:true,busy:false}));
      return null;
    }
  },[key,load]);
  useEffect(()=>{
    let alive=true;const request=generation;
    if(active)queueMicrotask(()=>{if(alive)void refresh();});
    return()=>{alive=false;request.current++;};
  },[refresh,active]);
  return {...(state.key===key?state:{data:null,error:false,busy:active,retrievedAt:null}),refresh};
}
