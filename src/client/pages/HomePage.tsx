import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { APP_MANIFESTS } from '../../apps/client';
import type { AnyAppManifest } from '../../apps/types';
import type { MeUser } from '../../shared/auth';
import { PageTop } from '../components/sound';
import { AdminLink } from '../components/admin/AdminLink';
import { DailyGoal } from '../components/home/DailyGoal';
import { GameList } from '../components/home/GameList';
import { SettingsLink } from '../components/language/SettingsLink';
import { MascotGreeting } from '../components/mascot';
import { ReportButton } from '../components/report/ReportButton';
import '../components/rewards/rewards.css';
import { REWARDS_PATH } from '../router';
import { useSession } from '../session';

/**
 * Signed-in home (ENH-0002, ENH-0004): greets the kid by name and shows one card per installed
 * learning app with their level and XP. Admins also get the link to the admin console.
 * Everyone gets the Settings link (ENH-0005). The language buttons at the top stay: one tap
 * switches and saves the language, which is simpler for kids than the settings form.
 *
 * Otto the mascot (ENH-0028) greets the kid by name ("Ahoy, ola!") in place of a plain hello
 * line. Layout: `home__hero` is a two-column grid on wider screens; Otto sits with his line in
 * the first column (`MascotGreeting` wraps the line below him with large text), so the second
 * column stays empty and collapses.
 *
 * ENH-0020: the daily goal card sits under the greeting, before the game list.
 *
 * `apps` is injectable for tests (the fixture app); the default is the real registry.
 */
export function HomePage({
  user,
  apps = APP_MANIFESTS,
}: {
  user: MeUser;
  apps?: readonly AnyAppManifest[];
}) {
  const { t } = useTranslation(['common', 'auth', 'home', 'mascot', 'rewards']);
  const { signOut } = useSession();

  return (
    <main className="home">
      <PageTop />
      <header className="home__hero">
        <div className="home__greeting">
          <h1 className="home__brand">{t('common:app.name')}</h1>
          <MascotGreeting lineClassName="mascot-greeting__line--big">
            {t('mascot:greeting.home', { name: user.username })}
          </MascotGreeting>
          <p className="home__subtitle">{t('home:subtitle')}</p>
          {/* ENH-0035: the reward track. */}
          <Link className="button button--primary home__rewards-link" to={REWARDS_PATH}>
            {t('rewards:link')}
          </Link>
        </div>
      </header>
      <DailyGoal />
      <GameList apps={apps} />
      <footer className="home__footer">
        <SettingsLink />
        <AdminLink user={user} />
        <button type="button" className="button button--secondary" onClick={() => void signOut()}>
          {t('auth:signOut')}
        </button>
      </footer>
      <ReportButton />
    </main>
  );
}
