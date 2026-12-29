import { useHubLocale } from '../../i18n/HubLocaleContext';
import { activityComplete, courseKey, moduleHref, nextModuleActivity } from './hubLearningModel';
import { ProgressBar } from './HubLearningPath';

export default function HubLearningPreview({ next, modules, firstVisit, hasStudioEnrolments }) {
  const { t } = useHubLocale();
  if (!modules.length && hasStudioEnrolments) return null;

  const allComplete = modules.length > 0 && modules.every(({ module }) => module.completed);
  const activity = next && (next.activity || nextModuleActivity(next.module));
  const started = next && (next.activity || next.module.status === 'in_progress' || next.module.activities?.some(activityComplete));

  return (
    <section className="hub-home-card hub-next-step" aria-labelledby="hub-next-title">
      {next ? (
        <>
          <p className="hub-meta-label">{t(next.path.course.title || 'Assigned course')}</p>
          <h2 id="hub-next-title">{t(next.module.title)}</h2>
          {firstVisit && <p>{t('Start with the syllabus to review the objectives and prerequisites, then open your first activity. Your progress is saved as you go.')}</p>}
          {next.module.summary && <p>{t(next.module.summary)}</p>}
          {activity && <p><strong>{t('Next activity')}</strong> · {t(activity.title)}</p>}
          <ProgressBar progress={next.module.progress} label={t("Module progress")} />
          <div className="hub-home-actions">
            <a className="hub-primary-button" href={moduleHref(next.path, next.module, activity?.id)}>
              {t(started ? 'Resume learning' : 'Start learning')}
            </a>
            <a className="hub-secondary-button" href={`#/catalog?course=${encodeURIComponent(courseKey(next.path))}`}>{t('Preview syllabus')}</a>
          </div>
        </>
      ) : (
        <>
          <h2 id="hub-next-title">{t(allComplete ? 'Your assigned learning is up to date' : modules.length ? 'Your next module is locked' : 'No training assigned yet')}</h2>
          <p>{t(allComplete ? 'Review your completed modules and check your results.' : modules.length ? 'Open the syllabus to see what is required. Contact your trainer if you need help.' : 'Ask your trainer to assign a course. You can use free practice while you wait.')}</p>
          <div className="hub-home-actions">
            <a className="hub-primary-button" href={modules.length ? '#/catalog' : '#/practice'}>{t(allComplete ? 'Review modules' : modules.length ? 'View prerequisites' : 'Go to practice')}</a>
            {!modules.length && <a className="hub-secondary-button" href="#/catalog">{t('Browse modules')}</a>}
          </div>
        </>
      )}
    </section>
  );
}
