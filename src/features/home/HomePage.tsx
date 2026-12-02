import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Search } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { LoadingRegion, Skeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { CourseRow, CourseRowSkeleton } from '../../components/course/CourseRow';
import { PageGate } from '../../components/feedback/PageStates';
import { PageHeader } from '../../components/layout/PageHeader';
import { useLearner } from '../../state/learner';
import { useSimulatedLoad } from '../../hooks/useSimulatedLoad';
import { useFormat } from '../../i18n/format';
import { freeCourses, inProgressCourses, recommendedFor } from '../../lib/recommend';
import { CategoryTiles, ContinueStrip } from './HomeWidgets';

function greetingKey(hour: number) {
  if (hour < 12) return 'home.greeting.morning' as const;
  if (hour < 17) return 'home.greeting.afternoon' as const;
  return 'home.greeting.evening' as const;
}

/** Popular searches under the hero: one tap to a useful result list. */
const POPULAR = [
  { id: 'data', to: '/explore?q=data' },
  { id: 'cv', to: '/explore?q=cv' },
  { id: 'budget', to: '/explore?q=budget' },
  { id: 'freeCert', to: '/explore?cost=free&certificate=yes' },
] as const;

/**
 * Home's job is discovery: search is the hero (find a course in under 60 s) with popular
 * searches under it. "Continue" is a slim strip, then categories, recommendations and free courses.
 */
export default function HomePage() {
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const { state } = useLearner();
  const [query, setQuery] = useState('');
  const { status, retry } = useSimulatedLoad('home');
  const name = state.account?.name ?? '';

  const { continuing, recommended, free } = useMemo(
    () => ({ continuing: inProgressCourses(state)[0], recommended: recommendedFor(state), free: freeCourses(state) }),
    [state],
  );
  const interestNames = state.interests.map((id) => t(`categories.${id}`));

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      <PageHeader className="hidden md:flex" lead={<p className="text-lg font-semibold">{t(greetingKey(new Date().getHours()), { name })}</p>} />

      {/* Hero renders instantly (no fake delay) so the first paint is useful on 3G. Phones: on paper; wider: an indigo tile. */}
      <section aria-labelledby="home-title" className="flex flex-col gap-4 md:adire md:gap-5 md:rounded-xl md:bg-accent md:p-10 md:text-ink-inverse">
        <h1 id="home-title" className="text-2xl md:text-4xl md:text-ink-inverse">
          <span className="md:hidden">{t('home.heroMobile', { name })}</span>
          <span className="hidden md:inline">{t('home.subtitle')}</span>
        </h1>
        <form role="search" onSubmit={onSearch} className="flex max-w-3xl flex-col gap-3 sm:flex-row">
          <label htmlFor="home-search" className="sr-only">
            {t('home.search.label')}
          </label>
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
            <input
              id="home-search"
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('home.search.placeholder')}
              className="min-h-14 w-full rounded-full border-1.5 border-line-outline bg-surface pl-12 pr-4 text-base text-ink placeholder:text-ink-subtle md:border-transparent md:focus-visible:outline-white"
            />
          </div>
          {/* Ink, not indigo: the hero is indigo, and Home has no competing primary button. */}
          <Button type="submit" variant="dark" size="lg" className="hidden md:inline-flex md:focus-visible:outline-white">
            {t('home.search.submit')}
          </Button>
        </form>
        {/* Label above the chips: it names the group instead of competing with it. */}
        <div className="flex flex-col gap-2">
          <p id="popular-label" className="text-sm font-semibold text-ink-muted md:text-accent-muted">
            {t('home.popular.title')}
          </p>
          <div
            role="group"
            aria-labelledby="popular-label"
            className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
          >
            {POPULAR.map((p) => (
              <Link
                key={p.id}
                to={p.to}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full border-1.5 border-line-outline bg-surface px-4 text-sm font-semibold text-ink hover:border-ink md:border-white/40 md:bg-transparent md:text-ink-inverse md:hover:border-white md:hover:bg-white/10 md:focus-visible:outline-white"
              >
                {t(`home.popular.${p.id}`)}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <PageGate
        status={status}
        onRetry={retry}
        needsNetwork={false}
        skeleton={
          <LoadingRegion className="flex flex-col gap-10">
            <Skeleton className="h-24 w-full rounded-xl" />
            <CourseRowSkeleton />
          </LoadingRegion>
        }
      >
        {continuing && <ContinueStrip item={continuing} />}
        <CategoryTiles />
        <CourseRow
          title={t('home.rows.recommended')}
          subtitle={interestNames.length ? t('home.rows.recommendedBecause', { interests: f.list(interestNames) }) : t('home.rows.recommendedPopular')}
          courses={recommended}
          seeAll={{ to: state.interests.length ? `/explore?category=${state.interests.join(',')}` : '/explore', label: t('home.rows.seeAll') }}
        />
        <CourseRow
          title={t('home.rows.free')}
          subtitle={t('home.rows.freeSubtitle')}
          courses={free}
          seeAll={{ to: '/explore?cost=free', label: t('home.rows.seeAll') }}
        />
      </PageGate>
    </div>
  );
}
