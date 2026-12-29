import { Check, Flag, Lock } from 'lucide-react';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { checkpointName, courseSections, isCheckpoint, stepHref, stepNumber } from './hubLearningModel';
import { useRequirement } from './useRequirement';

function Step({ path, module, current }) {
  const { t } = useHubLocale();
  const requirement = useRequirement();
  const checkpoint = isCheckpoint(module);
  const status = module.completed ? t('Done') : module.locked ? requirement(path, module) : current ? t('You are here') : t('Open');
  const content = <>
    <span className={`hub-step-marker${checkpoint && !module.completed ? ' is-flag' : ''}`} aria-hidden="true">
      {module.completed ? <Check size={15}/> : checkpoint ? <Flag size={16}/> : stepNumber(path, module)}
    </span>
    <span className="hub-step-title">{t(module.title)}</span>
    <span className="hub-step-status">{status}</span>
  </>;
  if (module.locked) return <li><div className="hub-step is-locked">{content}</div></li>;
  return <li><a className={`hub-step${module.completed ? ' is-complete' : ''}`} href={stepHref(path, module)} aria-current={current ? 'step' : undefined}>{content}</a></li>;
}

function Steps({ path, modules, currentId }) {
  const { t } = useHubLocale();
  const pending = modules.findIndex(module => !module.completed);
  const done = pending > 1 ? modules.slice(0, pending) : [];
  const row = module => <Step key={module.id} path={path} module={module} current={module.id === currentId}/>;
  return <>
    {done.length > 0 && <details className="hub-steps-done">
      <summary className="hub-step is-complete">
        <span className="hub-step-marker" aria-hidden="true"><Check size={15}/></span>
        <span className="hub-step-title">{t('{0} steps done', [done.length])}</span>
        <span className="hub-step-toggle"><span>{t('Show')}</span><span>{t('Hide')}</span></span>
      </summary>
      <ol className="hub-steps">{done.map(row)}</ol>
    </details>}
    <ol className="hub-steps">{modules.slice(done.length).map(row)}</ol>
  </>;
}

export default function HubCoursePath({ path, currentId }) {
  const { t } = useHubLocale();
  const requirement = useRequirement();
  const sections = courseSections(path);
  if (!sections.length) return <p className="hub-empty-state">{t('No learning modules are currently assigned.')}</p>;
  if (sections.length === 1) return <div className="hub-path-section"><Steps path={path} modules={sections[0].modules} currentId={currentId}/></div>;
  return sections.map(({ checkpoint, modules }, index) => {
    const completed = modules.filter(module => module.completed).length;
    const locked = modules.every(module => module.locked);
    const name = checkpoint && checkpointName(t(checkpoint.title)).topic;
    const title = name || t(index === sections.length - 1 ? 'Final readiness' : 'Part {0}', [index + 1]);
    return <details className="hub-path-section" key={modules[0].id} open={!locked && completed < modules.length}>
      <summary>
        {locked && <Lock size={17} aria-hidden="true"/>}
        <strong>{title}</strong>
        <span className="hub-step-status">{locked ? requirement(path, modules[0]) : completed === modules.length ? t('Done') : t('{0} of {1} done', [completed, modules.length])}</span>
      </summary>
      <Steps path={path} modules={modules} currentId={currentId}/>
    </details>;
  });
}
