import { useEffect, useRef, useState } from 'react';
import { BookOpen, CircleCheck } from 'lucide-react';
import { assignHubCourse } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { hubServerMessage } from '../../i18n/hubLocale';
import { WorkspaceDialog } from '../layout/WorkspaceDialog';

export default function HubCourseAssignmentDialog({ account, courses, onClose, onViewLearning }) {
  const { t } = useHubLocale();
  const [courseId, setCourseId] = useState(courses[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const inFlight = useRef(false);
  const heading = useRef(null);
  const errorNotice = useRef(null);
  const course = courses.find(item => item.id === courseId);

  useEffect(() => {
    if (result) heading.current?.focus();
    if (error) errorNotice.current?.focus();
  }, [result, error]);

  async function assign(event) {
    event.preventDefault();
    if (!course || inFlight.current || result) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const { data } = await assignHubCourse(account.id, course.id);
      if (!data?.enrolment?.id && data?.enrolment?.existing !== true) {
        setError('The course assignment could not be confirmed. Try again.');
        return;
      }
      setResult({ title: course.title, existing: data.enrolment.existing === true });
    } catch (requestError) {
      const response = requestError?.response;
      const fallback = { key: 'The course could not be assigned. Try again.' };
      const message = response?.data?.error?.message;
      setError(response?.data?.error?.code === 'HUB_OBJECT_NOT_FOUND'
        ? 'The learner or course is unavailable for this assignment. Ask a training administrator to check your access.'
        : hubServerMessage(message, fallback));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function dismiss() {
    if (!inFlight.current) onClose();
  }

  return <WorkspaceDialog
    title={t(result ? (result.existing ? 'Course already assigned' : 'Course assigned') : 'Assign course')}
    icon={result ? <CircleCheck size={22} /> : <BookOpen size={22} />}
    tone={result ? 'success' : 'neutral'}
    titleRef={heading}
    description={<p><strong>{account.displayName}</strong>{account.username && <> · @{account.username}</>}</p>}
    busy={busy}
    onDismiss={dismiss}
  >
    {result ? <>
      <p className="work-dialog-feedback" role="status">{t(result.existing
        ? '{0} is already assigned to {1}.' : '{0} was assigned to {1}.', [t(result.title), account.displayName])}</p>
      <footer className="work-dialog-actions">
        <button type="button" className="work-button" onClick={dismiss}>{t('Close')}</button>
        {onViewLearning && <button type="button" className="work-button work-button-primary" onClick={onViewLearning}>{t('View learning progress')}</button>}
      </footer>
    </> : <form onSubmit={assign}>
      {courses.length ? <label className="work-dialog-field">{t('Course')}
        <select data-dialog-initial-focus value={courseId} disabled={busy} onChange={event => {
          setCourseId(event.target.value);
          setError(null);
        }}>
          {courses.map(item => <option value={item.id} key={item.id}>{t(item.title)}{item.is_provisional ? t(' (provisional)') : ''}</option>)}
        </select>
      </label> : <p>{t('No course is available to assign.')}</p>}
      {error && <p className="work-dialog-error" role="alert" tabIndex={-1} ref={errorNotice}>{t(error)}</p>}
      <footer className="work-dialog-actions">
        <button type="button" className="work-button" disabled={busy} onClick={dismiss}>{t('Cancel')}</button>
        <button type="submit" className="work-button work-button-primary" disabled={busy || !course}>{t(busy ? 'Assigning…' : 'Assign course')}</button>
      </footer>
    </form>}
  </WorkspaceDialog>;
}
