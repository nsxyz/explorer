import { t } from '../messages';
import { setVisibilityLighting, useVisibilityLighting } from '../scene/visibilityLighting';

export function VisibilityLightingToggle() {
  const enabled = useVisibilityLighting();
  return <button type="button" className="visibility-lighting-toggle"
    aria-label={t('Visibility lighting')} aria-pressed={enabled}
    title={t(enabled ? 'Turn off visibility lighting' : 'Turn on visibility lighting')}
    onClick={() => setVisibilityLighting(!enabled)}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </svg>
  </button>;
}
