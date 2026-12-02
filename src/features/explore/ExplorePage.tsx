import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronDown, SearchX, SlidersHorizontal, Search, X } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { RemovableChip } from '../../components/ui/Chip';
import { BottomSheet } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingRegion, SkeletonCourseCard } from '../../components/ui/Skeleton';
import { CourseCard } from '../../components/course/CourseCard';
import { OfflinePageState, PageGate } from '../../components/feedback/PageStates';
import { useOnline } from '../../state/network';
import { COURSES } from '../../data/courses';
import { useFormat } from '../../i18n/format';
import { useDebounce } from '../../hooks/useDebounce';
import { useSimulatedLoad } from '../../hooks/useSimulatedLoad';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { applyFilters, byPopularity, scoreCourse, sortCourses, tokenize, type ActiveFilters } from '../../lib/search';
import { FILTER_GROUPS, SORTS, type SortId } from './filters.config';
import { FilterPanel } from './FilterPanel';
import { PageHeader } from '../../components/layout/PageHeader';
import { AskLumenPrompt } from '../../components/assistant/AskLumenPrompt';

function readFilters(params: URLSearchParams): ActiveFilters {
  return Object.fromEntries(FILTER_GROUPS.map((g) => [g.id, (params.get(g.id) ?? '').split(',').filter((id) => g.options.some((o) => o.id === id))]));
}

/**
 * Course discovery. All state lives in the URL (?q=&level=&sort=) so results
 * are shareable, survive refresh, and the back button works.
 */
export default function ExplorePage() {
  const { t } = useTranslation();
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const { status, retry } = useSimulatedLoad('explore');
  const desktop = useMediaQuery('(min-width: 1024px)');
  const [sheetOpen, setSheetOpen] = useState(false);
  const online = useOnline();

  // Instant search: the input updates immediately; the URL (and results) follow 200ms later.
  const urlQuery = params.get('q') ?? '';
  const [query, setQuery] = useState(urlQuery);
  const debounced = useDebounce(query, 200);
  useEffect(() => {
    if (debounced === (params.get('q') ?? '')) return;
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (debounced.trim()) next.set('q', debounced);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [debounced, params, setParams]);

  const active = useMemo(() => readFilters(params), [params]);
  const tokens = useMemo(() => tokenize(urlQuery), [urlQuery]);
  const sortParam = params.get('sort') as SortId | null;
  const sort: SortId = sortParam && SORTS.includes(sortParam) ? sortParam : tokens.length ? 'relevance' : 'popular';

  const results = useMemo(() => {
    const scored = applyFilters(COURSES, active)
      .map((course) => ({
        course,
        score: scoreCourse(course, tokens, { category: t(`categories.${course.category}`), level: t(`course.level.${course.level}`) }),
      }))
      .filter((r) => r.score > 0);
    return sortCourses(scored, sort).map((r) => r.course);
  }, [active, tokens, sort, t]);

  const activeChips = FILTER_GROUPS.flatMap((g) =>
    (active[g.id] ?? []).map((id) => {
      const option = g.options.find((o) => o.id === id)!;
      return { groupId: g.id, optionId: id, label: option.label(t, f.naira) };
    }),
  );
  const activeCount = activeChips.length;

  const toggle = (groupId: string, optionId: string) => {
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        const current = (next.get(groupId) ?? '').split(',').filter(Boolean);
        const updated = current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId];
        if (updated.length) next.set(groupId, updated.join(','));
        else next.delete(groupId);
        return next;
      },
      { replace: true },
    );
  };

  const clearAll = () => {
    setQuery('');
    setParams(new URLSearchParams(sortParam ? { sort: sortParam } : {}), { replace: true });
  };

  const setSort = (value: SortId) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set('sort', value);
        return next;
      },
      { replace: true },
    );

  // Name the search in the count: "3 courses for “data”".
  const countText = urlQuery.trim() ? t('explore.countFor', { count: results.length, query: urlQuery.trim() }) : t('explore.count', { count: results.length });

  // Offline: no half-working search UI, just what still works.
  if (!online) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('explore.title')} />
        <OfflinePageState title={t('offline.page.exploreTitle')} headingLevel="h2" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <PageHeader title={t('explore.title')} />
        <form role="search" onSubmit={(e) => e.preventDefault()}>
          <Input
            size="lg"
            type="search"
            enterKeyHint="search"
            label={t('explore.search.label')}
            hideLabel
            leadingIcon={Search}
            placeholder={t('explore.search.placeholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            trailing={
              query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('explore.search.clear')}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-sunken"
                >
                  <X aria-hidden className="h-5 w-5" />
                </button>
              ) : undefined
            }
          />
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {desktop && (
          <aside aria-label={t('explore.filters.title')} className="flex flex-col gap-5 self-start rounded-xl bg-surface p-5">
            <div className="flex min-h-11 items-center justify-between gap-2">
              <h2 className="text-lg">{t('explore.filters.title')}</h2>
              {activeCount > 0 && (
                <Button variant="tertiary" size="sm" onClick={clearAll}>
                  {t('explore.clearAll')}
                </Button>
              )}
            </div>
            <FilterPanel active={active} onToggle={toggle} />
          </aside>
        )}

        <section aria-labelledby="explore-results" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {!desktop && (
              <Button variant="dark" icon={SlidersHorizontal} onClick={() => setSheetOpen(true)} size="sm">
                {activeCount ? t('explore.filters.buttonCount', { count: activeCount }) : t('explore.filters.button')}
              </Button>
            )}
            {/* Desktop: the count is the results heading. */}
            <h2 id="explore-results" className="text-xl max-lg:sr-only">
              {status === 'ready' ? countText : t('explore.resultsHeading')}
            </h2>
            <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-ink-muted">
              <span className="max-sm:sr-only">{t('explore.sort.label')}</span>
              {/* Native select for phones and screen readers; custom chevron so it matches the other pills. */}
              <span className="relative inline-flex">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortId)}
                  className="min-h-11 appearance-none rounded-full border-1.5 border-line-outline bg-surface py-2 pl-4 pr-10 text-sm font-semibold text-ink transition-colors duration-fast hover:border-ink-muted"
                >
                  {SORTS.map((s) => (
                    <option key={s} value={s} disabled={s === 'relevance' && tokens.length === 0}>
                      {t(`explore.sort.${s}`)}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              </span>
            </label>
          </div>

          {activeCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((c) => (
                <RemovableChip key={`${c.groupId}-${c.optionId}`} label={c.label} onRemove={() => toggle(c.groupId, c.optionId)} />
              ))}
              <Button variant="tertiary" size="sm" onClick={clearAll}>
                {t('explore.clearAll')}
              </Button>
            </div>
          )}
          {/* Announced as results change; visible on phones under the chips (reference: MobileExplore). */}
          <p aria-live="polite" aria-atomic="true" className="font-bold text-ink lg:sr-only">
            {status === 'ready' ? countText : ''}
          </p>

          <PageGate
            status={status}
            onRetry={retry}
            offlineTitle={t('offline.page.exploreTitle')}
            skeleton={
              <LoadingRegion className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <SkeletonCourseCard key={i} />
                ))}
              </LoadingRegion>
            }
          >
            {results.length > 0 ? (
              <>
                <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
                  {results.map((course) => (
                    <li key={course.id} className="flex">
                      {/* Compact rows on phones: more results per screen. */}
                      <CourseCard course={course} className="w-full" layout="responsive" headingLevel="h3" showHours />
                    </li>
                  ))}
                </ul>
                <AskLumenPrompt text={t('explore.askPrompt')} />
              </>
            ) : (
              <EmptyState
                framed
                icon={SearchX}
                title={urlQuery ? t('explore.empty.titleQuery', { query: urlQuery }) : t('explore.empty.title')}
                body={t('explore.empty.body')}
                action={
                  <Button variant="primary" onClick={clearAll}>
                    {t('explore.empty.action')}
                  </Button>
                }
              >
                <div className="flex flex-col gap-4 text-left">
                  <h3 className="text-base font-bold">{t('explore.empty.popular')}</h3>
                  <ul className="grid grid-cols-1 gap-3 rounded-lg bg-surface-sunken p-3 lg:grid-cols-2">
                    {byPopularity(COURSES)
                      .slice(0, 4)
                      .map((course) => (
                        <li key={course.id} className="flex">
                          <CourseCard course={course} layout="horizontal" headingLevel="h4" className="w-full" />
                        </li>
                      ))}
                  </ul>
                </div>
              </EmptyState>
            )}
          </PageGate>
        </section>
      </div>

      {!desktop && (
        <BottomSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={t('explore.filters.title')}
          footer={
            <div className="flex items-center gap-3">
              {activeCount > 0 && (
                <Button variant="tertiary" onClick={clearAll}>
                  {t('explore.clearAll')}
                </Button>
              )}
              <Button variant="primary" className="flex-1" onClick={() => setSheetOpen(false)}>
                {t('explore.filters.show', { count: results.length })}
              </Button>
            </div>
          }
        >
          <FilterPanel active={active} onToggle={toggle} compact />
        </BottomSheet>
      )}
    </div>
  );
}
