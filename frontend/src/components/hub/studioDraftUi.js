import { hubServerMessage } from '../../i18n/hubLocale';

export const emptyStudioAudience = { mode: 'selected', learnerIds: [], cohortIds: [], futureMembers: false, allLearners: false, dueOn: null };
export const starterDocument = title => ({ title, titleEs: '', description: '', descriptionEs: '', minutes: null, coverAssetId: null, bilingual: false, modules: [] });

export function studioError(error, t) {
  return t(hubServerMessage(error?.response?.data?.error?.message || 'The course workspace could not be loaded. Try again.'));
}
