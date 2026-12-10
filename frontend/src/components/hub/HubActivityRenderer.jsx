import {useHubLocale} from '../../i18n/HubLocaleContext';
import {hubActivityHandler, isHubPracticeHandler} from './hubModuleContract';
import HubContentScope from '../../i18n/HubContentScope';
import {useHubContentText} from '../../i18n/HubContentContext';
import { useMemo, useState } from 'react';

import HubAccountIdLabActivity from './HubAccountIdLabActivity';
import HubAddCreditsActivity from './HubAddCreditsActivity';
import HubWithdrawCreditsActivity from './HubWithdrawCreditsActivity';
import HubExactPlayerSearchActivity from './HubExactPlayerSearchActivity';
import HubFocusedBalanceActivity from './HubFocusedBalanceActivity';
import HubAccountPracticeActivity from './HubAccountPracticeActivity';
import HubPasswordResetActivity from './HubPasswordResetActivity';
import HubExceptionPracticeActivity from './HubExceptionPracticeActivity';
import HubMixedPracticeActivity from './HubMixedPracticeActivity';
import HubMediaItem from './HubMediaItem';
import HubLabWorkspace from './HubLabWorkspace';
import HubProgressBar from './HubProgressBar';
import { evaluationHref, readingMinutes } from './hubLearningModel';

const activityLabels = { article: 'Reading', checklist: 'Self-check', acknowledgement: 'Acknowledgement', official: 'Official evaluation' };

const normaliseItems = (items = []) => items.map((item, index) => ({
  id: typeof item === 'string' ? `item-${index}` : item.id || `item-${index}`,
  label: typeof item === 'string' ? item : item.label || item.text || '',
}));

function ArticleContent({ content }) {
  const {t}=useHubLocale();
  const ct=useHubContentText();
  const paragraphs = content?.paragraphs || (content?.body ? [content.body] : []);
  const sections = content?.sections || [];
  const lists = [
    ['Learning objectives', content?.learningObjectives],
    ['Key points', content?.keyPoints],
    ['Topics', content?.topics],
    ['Steps', content?.steps],
  ].filter(([, items]) => items?.length);

  return (
    <div className="hub-prose">
      {paragraphs.map((paragraph, index) => <p key={`paragraph-${index}`}>{ct(paragraph)}</p>)}
      {content?.summary && <p>{ct(content.summary)}</p>}
      {lists.map(([title, items]) => (
        <section key={title}>
          <h3>{t(title)}</h3>
          <ul>{items.map((item, index) => <li key={`${title}-${index}`}>{ct(item)}</li>)}</ul>
        </section>
      ))}
      {sections.map((section, index) => (
        <section key={section.id || `section-${index}`}>
          {section.title && <h3>{ct(section.title)}</h3>}
          {(section.paragraphs || []).map((paragraph, paragraphIndex) => (
            <p key={`section-${index}-paragraph-${paragraphIndex}`}>{ct(paragraph)}</p>
          ))}
          {section.items?.length > 0 && (
            <ul>
              {section.items.map((item, itemIndex) => (
                <li key={typeof item === 'string' ? `${item}-${itemIndex}` : item.id || itemIndex}>
                  {ct(typeof item === 'string' ? item : item.text || item.label)}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function ChecklistContent({ activity, disabled, onComplete, onProgress }) {
  const {t} = useHubLocale();
  const ct=useHubContentText();
  const items = useMemo(
    () => normaliseItems(activity.content?.items || activity.content?.prompts || activity.content?.steps || []),
    [activity.content?.items, activity.content?.prompts, activity.content?.steps]
  );
  const [checked, setChecked] = useState(() => new Set());
  const allChecked = items.length > 0 && items.every((item) => checked.has(item.id));

  const toggleItem = (itemId) => {
    const next = new Set(checked);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    setChecked(next);
    // Recording the finished checklist is its last step.
    onProgress(next.size, items.length + 1);
  };

  return (
    <div>
      {(activity.content?.introduction || activity.content?.instructions || activity.content?.summary) && (
        <p className="hub-activity-intro">
          {ct(activity.content.introduction || activity.content.instructions || activity.content.summary)}
        </p>
      )}
      <fieldset className="hub-checklist" disabled={disabled}>
        <legend className="sr-only">{ct(activity.title)}{t(" checklist")}</legend>
        {items.map((item) => (
          <label key={item.id}>
            <input
              type="checkbox"
              checked={checked.has(item.id)}
              onChange={() => toggleItem(item.id)}
            />
            <span>{ct(item.label)}</span>
          </label>
        ))}
      </fieldset>
      {!activity.completed && (
        <button className="hub-primary-button" type="button" disabled={disabled || !allChecked} onClick={() => onComplete({})}>{t("Complete checklist")}</button>
      )}
    </div>
  );
}

function AcknowledgementContent({ activity, disabled, onComplete }) {
  const {t} = useHubLocale();
  const ct=useHubContentText();
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <div>
      {(activity.content?.body || activity.content?.summary || activity.content?.instructions) && (
        <p className="hub-activity-intro">
          {ct(activity.content.body || activity.content.summary || activity.content.instructions)}
        </p>
      )}
      {!activity.completed && (
        <>
          <label className="hub-acknowledgement">
            <input
              type="checkbox"
              checked={acknowledged}
              disabled={disabled}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            <span>{ct(activity.content?.statement || "I acknowledge that I have reviewed this assigned material.")}</span>
          </label>
          <button
            className="hub-primary-button"
            type="button"
            disabled={disabled || !acknowledged}
            onClick={() => onComplete({ acknowledged: true })}
          >{t("Record acknowledgement")}</button>
        </>
      )}
    </div>
  );
}

function PolicyBlockedContent({ activity }) {
  const {t} = useHubLocale();
  return (
    <div className="hub-policy-block" role="status">
      <strong>{t("Approved configuration required")}</strong>
      <p>{t(activity.content?.blockedReason || "This simulator activity remains unavailable until its business policy is approved.")}</p>
    </div>
  );
}

export default function HubActivityRenderer(props){return <HubContentScope translation={props.activity.displayTranslation}><HubActivityBody {...props}/></HubContentScope>;}
function HubActivityBody({ activity, busy, percentage, onProgress, saveFailed, syncing, onReloadProgress, onComplete, reference }) {
  const {t} = useHubLocale();
  const ct=useHubContentText();
  const type = activity.type?.toLowerCase();
  const handler = hubActivityHandler(activity);
  const [balanceVerified, setBalanceVerified] = useState(false);
  const disabled = busy || syncing || activity.completed || activity.readOnly;
  const isLab = isHubPracticeHandler(handler);
  const minutes = readingMinutes(activity);
  const resources = (activity.content?.mediaAssetIds || []).map((id, index) => <HubMediaItem key={id} assetId={id} label={t('Open training asset {0}', [index + 1])}/>);
  const status = busy ? 'Saving progress…' : syncing ? 'Refreshing progress…' : activity.completed ? 'Completed'
    : activity.readOnly ? 'Read only' : percentage > 0 || activity.status === 'in_progress' ? 'In progress' : 'Assigned';

  return (
    <article className={`hub-activity-card${isLab ? ' hub-lab-activity' : ''}`} data-hub-activity-id={activity.id} aria-labelledby={`activity-${activity.id}-title`}>
      <header className="hub-activity-header">
        <div>
          <span className="hub-eyebrow">{t(isLab ? 'Hands-on practice' : activityLabels[handler] || type || 'Activity')}</span>
          <h2 id={`activity-${activity.id}-title`}>{ct(activity.title)}</h2>
          {minutes && <p className="hub-meta-label">{t('About {0} min of reading', [minutes])}</p>}
        </div>
        <span className={`hub-status ${activity.completed ? 'is-complete' : ''}`} role="status">
          {t(status)}
        </span>
      </header>
      <HubProgressBar label={t("Activity progress")} percentage={percentage} />
      {saveFailed && <div className="hub-inline-notice">
        <p role="alert">{t('Progress could not be confirmed. Refresh to check what was saved.')}</p>
        <button type="button" className="hub-secondary-button" disabled={syncing} onClick={onReloadProgress}>{t('Refresh progress')}</button>
      </div>}

      {(activity.provisional || activity.scored === false) && (
        <p className="hub-content-classification">
          {activity.provisional ? t("Provisional") : t("Validated")} · {activity.scored === false ? t("Non-scored") : t("Scoring status assigned by server")}
        </p>
      )}

      {!isLab && activity.summary && <p className="hub-activity-summary">{ct(activity.summary)}</p>}
      {!isLab && reference}
      {!isLab && resources}
      {handler==='official'&&<div className="hub-inline-notice">
        <p>{t('This module completes after a successful official result is submitted.')}</p>
        <a className="hub-primary-button" href={evaluationHref(activity.content?.evaluationCode)}>{t('View evaluation status')}</a>
      </div>}

      {handler === 'article' && (
        <>
          <ArticleContent content={activity.content} />
          {!activity.completed && (
            <button className="hub-primary-button" type="button" disabled={disabled} onClick={() => onComplete({})}>{t("Mark article complete")}</button>
          )}
        </>
      )}
      {handler === 'checklist' && (
        <ChecklistContent activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />
      )}
      {handler === 'acknowledgement' && (
        <AcknowledgementContent activity={activity} disabled={disabled} onComplete={onComplete} />
      )}
      {isLab && <HubLabWorkspace activity={activity} handler={handler} balanceVerified={balanceVerified} resources={resources} reference={reference}>
        {handler === 'account' && <HubAccountPracticeActivity activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />}
        {handler === 'password' && <HubPasswordResetActivity activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />}
        {handler === 'exception' && <HubExceptionPracticeActivity activity={activity} disabled={disabled} onComplete={onComplete} />}
        {handler === 'mixed' && <HubMixedPracticeActivity activity={activity} busy={busy || syncing} onComplete={onComplete} onProgress={onProgress}/>}
        {handler === 'ruleLab' && <HubAccountIdLabActivity activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />}
        {handler === 'balance' && <HubFocusedBalanceActivity activity={activity} disabled={disabled} onComplete={async state => {
          const saved = await onComplete(state);
          if (saved) setBalanceVerified(true);
          return saved;
        }} />}
        {handler === 'addCredits' && <HubAddCreditsActivity activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />}
        {handler === 'withdrawCredits' && <HubWithdrawCreditsActivity activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />}
        {handler === 'search' && <HubExactPlayerSearchActivity activity={activity} disabled={disabled} onComplete={onComplete} onProgress={onProgress} />}
      </HubLabWorkspace>}
      {handler === 'policyBlocked' && (
        <PolicyBlockedContent activity={activity} />
      )}
      {handler === 'unsupported' && (
        <p className="hub-inline-notice" role="status">{t("This assigned activity type is not available in the current Hub foundation.")}</p>
      )}
    </article>
  );
}
