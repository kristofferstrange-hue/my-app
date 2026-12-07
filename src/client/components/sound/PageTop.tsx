import { LanguageSwitcher } from '../LanguageSwitcher';
import { SoundToggles } from './SoundToggles';

/**
 * The top row of signed-in kid pages (ENH-0030): the Music and Sounds switches next to the
 * language buttons. In normal flow at the top right and wrapping when there is no room
 * (phones, large text), like the language buttons alone (BUG-0010), so the heading below is
 * never covered. Sign-in and setup pages keep the language buttons only.
 */
export function PageTop() {
  return (
    <div className="page-top">
      <SoundToggles />
      <LanguageSwitcher />
    </div>
  );
}
