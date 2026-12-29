import {getHubScoredEvaluationPolicies} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubAssignTraining from './HubAssignTraining';
import HubMediaLibrary from './HubMediaLibrary';
import HubStudioAssignments from './HubStudioAssignments';
import HubStudioCourses from './HubStudioCourses';
import HubTrainerEvaluations from './HubTrainerEvaluations';
import HubTrainerGroups from './HubTrainerGroups';
import HubTrainerLearners from './HubTrainerLearners';
import {HubTabs, HubTrainerHeader} from './HubTrainerPage';
import HubTrainerRecord from './HubTrainerRecord';
import HubTrainerToday from './HubTrainerToday';
import HubWorkspacePanel from './HubWorkspacePanel';
import {assignHref, courseTabs, trainerPages, trainerSection} from './trainerModel';
import {useHubResource} from './useHubResource';

function CourseHeader({current, children}) {
  const {t} = useHubLocale();
  return <><HubTrainerHeader title={t('Courses')} actions={<>{current !== 'media' && <a className="hub-secondary-button" href={assignHref()}>{t('Assign training')}</a>}{children}</>}/>
    <HubTabs tabs={courseTabs} current={current} label={t('Courses')}/></>;
}

const usesCheckpoints = ['home', 'management', 'evaluations', 'reports', 'detail'];

/** Every trainer page. One read of checkpoint results serves the pages that need it. */
export default function HubTrainerPanels({section, staffSection, detail, context, studioCourseId, onNavigateCourse, backHash, onBack, onDeactivated}) {
  const {t} = useHubLocale();
  const evaluations = useHubResource('trainer-evaluations', getHubScoredEvaluationPolicies, usesCheckpoints.includes(section));
  const from = trainerSection(backHash.replace('#hub-', '')).split('/')[0];
  const back = trainerPages.find(page => page.sections.includes(from)) || trainerPages[1];
  const evaluationView = section === 'reports' ? 'reports' : 'evaluations';
  return <>
    <HubWorkspacePanel id="hub-home" active={section === 'home'}><HubTrainerToday active={section === 'home'} evaluations={evaluations}/></HubWorkspacePanel>
    <HubWorkspacePanel id="hub-management" active={section === 'management'}><HubTrainerLearners active={section === 'management'} evaluations={evaluations} allowNewHire={context.studioAvailable}/></HubWorkspacePanel>
    <HubWorkspacePanel id="hub-groups" active={section === 'groups'}><HubTrainerGroups active={section === 'groups'}/></HubWorkspacePanel>
    <HubWorkspacePanel id="hub-curriculum" active={section === 'curriculum'}><HubStudioCourses active={section === 'curriculum'} routeCourseId={studioCourseId} onNavigateCourse={onNavigateCourse}
      header={action => <CourseHeader current="curriculum">{action}</CourseHeader>}/></HubWorkspacePanel>
    {section === 'assign' && <div id="hub-assign"><HubAssignTraining key={staffSection} query={staffSection.split('?')[1] || ''}/></div>}
    {section === 'assignments' && <div id="hub-assignments"><HubStudioAssignments header={<CourseHeader current="assignments"/>}/></div>}
    <HubWorkspacePanel id="hub-media" active={section === 'media'}><section className="hub-trainer-page"><CourseHeader current="media"/><HubMediaLibrary canEdit={false}/></section></HubWorkspacePanel>
    <HubWorkspacePanel id={`hub-${evaluationView}`} active={['evaluations', 'reports'].includes(section)}><HubTrainerEvaluations view={evaluationView} evaluations={evaluations}/></HubWorkspacePanel>
    {detail && <HubTrainerRecord key={detail[1]} learnerId={decodeURIComponent(detail[1])} tab={detail[2] || 'evaluations'} query={detail[3] || ''} evaluations={evaluations}
      canResetPassword={context.recoveryAvailable} backLabel={t(back.label)} onBack={onBack} onDeactivated={onDeactivated}/>}
  </>;
}
