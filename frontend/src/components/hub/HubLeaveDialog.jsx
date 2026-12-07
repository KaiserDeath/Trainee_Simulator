import {useHubLocale} from '../../i18n/HubLocaleContext';
import { WorkspaceConfirm } from '../layout/WorkspaceDialog';
export default function HubLeaveDialog({decision, resolve, saving}) {
  const {t, locale} = useHubLocale();
  if (!decision) return null;
  return <WorkspaceConfirm
    lang={locale}
    title={t('Unsaved coaching note')}
    description={t(saving ? 'Resolve the pending save before leaving. Your note is still here.' : 'Stay to keep editing, or discard this draft and leave.')}
    dismissLabel={t('Stay')}
    confirmLabel={t('Discard draft')}
    onDismiss={() => resolve(false)}
    onConfirm={saving ? undefined : () => resolve(true)}
  />;
}
