import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSounds } from '../../audio';
import './sound.css';

/**
 * The "Music" and "Sounds" switches (ENH-0030), signed-in pages only, next to the language
 * buttons. Real toggle buttons (`aria-pressed`); the state is shown with an icon and the text
 * "On"/"Off", never colour alone. The accessible name is just "Music"/"Sounds" (the pressed
 * state is announced by the screen reader). Renders nothing outside a `SoundProvider`.
 */
export function SoundToggles({ className }: { className?: string }) {
  const { t } = useTranslation('common');
  const sound = useSounds();
  if (!sound) return null;
  return (
    <div
      className={['sound-toggles', className].filter(Boolean).join(' ')}
      role="group"
      aria-label={t('sound.label')}
    >
      <Toggle
        on={sound.music}
        name={t('sound.music')}
        state={sound.music ? t('sound.on') : t('sound.off')}
        icon={<MusicIcon on={sound.music} />}
        onChange={sound.setMusic}
        testId="toggle-music"
      />
      <Toggle
        on={sound.sounds}
        name={t('sound.sounds')}
        state={sound.sounds ? t('sound.on') : t('sound.off')}
        icon={<SpeakerIcon on={sound.sounds} />}
        onChange={sound.setSounds}
        testId="toggle-sounds"
      />
    </div>
  );
}

function Toggle({
  on,
  name,
  state,
  icon,
  onChange,
  testId,
}: {
  on: boolean;
  name: string;
  state: string;
  icon: ReactNode;
  onChange: (on: boolean) => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={on}
      data-testid={testId}
      onClick={() => onChange(!on)}
    >
      {icon}
      <span className="sound-toggle__name">{name}</span>
      {/* Visible on/off text; screen readers get the same from aria-pressed. */}
      <span className="sound-toggle__state" aria-hidden="true">
        {state}
      </span>
    </button>
  );
}

const ICON = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  focusable: 'false',
  className: 'sound-toggle__icon',
} as const;

/** A music note; crossed out when off. */
function MusicIcon({ on }: { on: boolean }) {
  return (
    <svg {...ICON} data-on={on}>
      <path
        d="M9 18V5l11-2v13"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="6" cy="18" r="3" fill="currentColor" />
      <circle cx="17" cy="16" r="3" fill="currentColor" />
      {on ? null : <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2.5" />}
    </svg>
  );
}

/** A speaker with sound waves when on, with a cross when off. */
function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg {...ICON} data-on={on}>
      <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
      {on ? (
        <path
          d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}
