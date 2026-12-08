import { useEffect, useRef } from 'react';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { useHubContentText } from '../../i18n/HubContentContext';

const balanceObjective = 'Read the assigned player’s Credit and Available Balance in Orion Stars.';
const balanceChecks = [
  'Find the assigned player in Orion Stars.',
  'Identify Credit and Available Balance as separate values.',
  'Be ready to enter both values in the Trez Backend update form.',
];

const practiceGuides = {
  account_id_lab: ['Construct a Game ID using the assigned account rule.', 'Check the identifier, then complete the rule practice.'],
  account: ['Create the assigned player and confirm the same account in Trez Backend.', 'Completion requires confirmation of the original Backend request.'],
  ruleLab: ['Construct a Game ID using the assigned account rule.', 'Check the identifier, then complete the rule practice.'],
  search: ['Find and positively identify the exact player created earlier.', 'The Hub records completion after you confirm the exact player.'],
  balance: [balanceObjective, 'Completion is recorded after the Hub verifies both values.'],
  addCredits: ['Check the assigned player and review the credit movement before recording a decision.', 'Settle the existing Backend request after reviewing the game-side evidence.'],
  withdrawCredits: ['Check the assigned player and review the withdrawal before recording a decision.', 'Settle the existing Backend request after reviewing the game-side evidence.'],
  password: ['Reset the password for the assigned training player.', 'Completion requires confirmation of the matching reset request in Trez Backend.'],
  exception: ['Use the available evidence to decide how to handle the exception.', 'The Hub checks your decision against the recorded scenario.'],
  mixed: ['Work through the assigned practice cases in sequence.', 'The Hub records the result of the practice run and keeps formal evaluation results separate.'],
};

function BriefList({ items, ordered = false }) {
  const ct = useHubContentText();
  const List = ordered ? 'ol' : 'ul';
  if (!items?.length) return null;
  return <List>{items.map((item, index) => <li key={index}>{ct(item)}</li>)}</List>;
}

function LabReadiness({ items, authored }) {
  const { t } = useHubLocale();
  const ct = useHubContentText();
  return (
    <fieldset className="hub-lab-readiness" data-hub-readiness>
      <legend>{t('Readiness checklist')}</legend>
      <p>{t('Optional. These checks are for your own preparation.')}</p>
      {items.map((item, index) => (
        <label key={`${index}-${item}`}><input type="checkbox"/><span>{authored ? ct(item) : t(item)}</span></label>
      ))}
    </fieldset>
  );
}

function PracticeRecap({ heading, verified }) {
  const { t } = useHubLocale();

  return (
    <div className="hub-lab-recap">
      <h3 ref={heading} tabIndex={-1}>{t('Practice completed')}</h3>
      <p>{t(verified
        ? 'The Hub verified the Credit and Available Balance you submitted.'
        : 'The Hub recorded your practice completion.')}</p>
    </div>
  );
}

export default function HubLabWorkspace({ activity, handler, balanceVerified, resources, reference, children }) {
  const { t } = useHubLocale();
  const ct = useHubContentText();
  const content = activity.content || {};
  const overview = activity.summary || content.introduction || content.summary;
  const instructions = Array.isArray(content.instructions) ? content.instructions : [content.instructions].filter(Boolean);
  const objectives = Array.isArray(content.learningObjectives) ? content.learningObjectives : [];
  const readiness = Array.isArray(content.keyPoints) ? content.keyPoints : [];
  const steps = !instructions.length && Array.isArray(content.steps) ? content.steps : instructions;
  const balance = handler === 'balance';
  const [objective, completion] = practiceGuides[content.executionKind] || practiceGuides[handler] || [];
  const prep = readiness.length ? readiness : balance ? balanceChecks : [];
  const showRecap = Boolean(activity.completed);
  const previousRecap = useRef(showRecap);
  const recapHeading = useRef(null);
  useEffect(() => {
    if (showRecap && !previousRecap.current && !recapHeading.current?.closest('[hidden]')) recapHeading.current?.focus();
    previousRecap.current = showRecap;
  }, [showRecap]);

  return (
    <div className={`hub-lab-layout${instructions.length ? ' has-authored-instructions' : ''}`}>
      <aside className="hub-lab-brief" aria-label={t('Lab instructions')}>
        <details open>
          <summary>{t('Lab briefing')}</summary>
          <div className="hub-lab-brief-content">
            {overview && <p>{ct(overview)}</p>}
            {objectives.length > 0 && <section><h3>{t('Learning objectives')}</h3><BriefList items={objectives}/></section>}
            {objective && objectives.length === 0 && <section><h3>{t('Learning objectives')}</h3><p>{t(objective)}</p></section>}
            {prep.length > 0 && !showRecap && <LabReadiness items={prep} authored={readiness.length > 0}/>}
            {completion && <p className="hub-lab-completion-rule">{t(completion)}</p>}
            {steps.length > 0 && <section><h3>{t('Lab instructions')}</h3><BriefList items={steps} ordered/></section>}
            {!objective && !overview && !objectives.length && !steps.length && <p>{t('Follow the instructions shown in the practice activity.')}</p>}
            {resources}
          </div>
        </details>
        {reference}
      </aside>
      <div className="hub-lab-surface" role="region" aria-label={t('Practice workspace')}>
        {showRecap && <PracticeRecap heading={recapHeading} verified={balance && balanceVerified}/>}
        {(!showRecap || !balance) && children}
      </div>
    </div>
  );
}
