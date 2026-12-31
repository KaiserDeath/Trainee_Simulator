import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { formatProgressPercentage } from './hubLearningModel';

export function HubBackLink({ href, children }) {
  return <a className="hub-back-link" href={href}><ArrowLeft size={18} aria-hidden="true"/>{children}</a>;
}

export function HubNextLink({ href, children }) {
  return <a className="hub-primary-button hub-next-button" href={href}>{children}<ArrowRight size={18} aria-hidden="true"/></a>;
}

/** The end of a finished step. `focus` moves the reader here when the button they used is gone. */
export function HubStepDone({ title, children, focus, action }) {
  const heading = useRef(null);
  useEffect(() => { if (focus) heading.current?.focus(); }, [focus]);
  return <section className="hub-step-done">
    <span className="hub-step-done-icon" aria-hidden="true"><Check size={26}/></span>
    <h2 ref={heading} tabIndex={-1}>{title}</h2>
    {children && <p>{children}</p>}
    {action}
  </section>;
}

/** Outline beside the lesson, or above it when the activity needs the full width. */
export default function HubLessonLayout({ title, step, items, wide, children }) {
  const { t, locale } = useHubLocale();
  return <div className={`hub-lesson${wide ? ' is-wide' : ''}`}>
    <div className="hub-lesson-outline">
      <HubBackLink href="#/home">{t('My course')}</HubBackLink>
      {step && <p className="hub-lesson-step">{step}</p>}
      <h1>{title}</h1>
      {items.length > 1 && <nav aria-label={t('In this step')}>
        <ol>{items.map((item, index) => <li key={item.id}>
          <a href={item.href} aria-current={item.active ? 'step' : undefined} className={item.complete ? 'is-complete' : undefined} onClick={item.onSelect}>
            <span className="hub-step-marker" aria-hidden="true">{item.complete ? <Check size={15}/> : index + 1}</span>
            <span className="hub-lesson-item">
              <span className="hub-lesson-item-title">{item.title}</span>{' '}
              <small>{item.kind}<span className="hub-lesson-item-state">{item.complete ? ` · ${t('Done')}` : item.percentage > 0 ? ` · ${formatProgressPercentage(item.percentage, locale)}` : ''}</span></small>
            </span>
          </a>
        </li>)}</ol>
      </nav>}
    </div>
    <div className="hub-lesson-body">{children}</div>
  </div>;
}
