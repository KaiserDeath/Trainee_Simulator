import { useHubLocale } from '../../i18n/HubLocaleContext';
import { checkpointName, isCheckpoint, missingPrerequisites, stepNumber } from './hubLearningModel';

/** Names what has to be finished first, in the same words the path uses. */
export function useRequirement() {
  const { t } = useHubLocale();
  return (path, module) => {
    const names = missingPrerequisites(path, module).map(({ module: required, title }) => !required ? t(title)
      : isCheckpoint(required) ? checkpointName(t(required.title)).short : t('step {0}', [stepNumber(path, required)]));
    return names.length ? t('Opens after {0}', [names.join(', ')]) : t('Not open yet');
  };
}
