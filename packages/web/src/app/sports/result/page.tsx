import { t } from '@lingui/core/macro';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BiPlay } from 'react-icons/bi';
import { PageBody } from '@/components/shell/page';
import { navigate, to } from '@/lib/paths';
import {
  fetchEventStats,
  fetchFootballMatch,
  fetchResultEvent,
  type FootballMatch,
  type StatRow,
} from '@/features/sports/results';
import {
  ResultCrest,
  resultFullDate,
  resultTime,
} from '@/features/sports/results-view';
import { FavouriteStar } from '@/features/sports/favourite-button';

const formatValue = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(2);

function StatBar({ row }: { row: StatRow }) {
  const total = row.home + row.away;
  const homeShare = total > 0 ? (row.home / total) * 100 : 50;
  return (
    <div data-ui="stat-row">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="w-16 font-semibold tabular-nums">
          {formatValue(row.home)}
        </span>
        <span className="min-w-0 truncate text-center text-[--muted]">
          {row.label}
        </span>
        <span className="w-16 text-end font-semibold tabular-nums">
          {formatValue(row.away)}
        </span>
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="bg-brand-400" style={{ width: `${homeShare}%` }} />
        <div
          className="bg-white/30"
          style={{ width: `${100 - homeShare}%` }}
        />
      </div>
    </div>
  );
}

/** The football-data.co.uk team stats as comparison rows, dropping empty ones. */
function footballStatRows(match: FootballMatch): StatRow[] {
  const rows: [string, number | undefined, number | undefined][] = [
    [t`Expected goals (xG)`, match.homeXg, match.awayXg],
    [t`Shots`, match.homeShots, match.awayShots],
    [t`Shots on target`, match.homeOnTarget, match.awayOnTarget],
    [t`Corners`, match.homeCorners, match.awayCorners],
    [t`Fouls`, match.homeFouls, match.awayFouls],
    [t`Yellow cards`, match.homeYellow, match.awayYellow],
    [t`Red cards`, match.homeRed, match.awayRed],
  ];
  return rows
    .filter(
      (row): row is [string, number, number] =>
        row[1] !== undefined && row[2] !== undefined
    )
    .map(([label, home, away]) => ({ label, home, away }));
}

export function SportsResultPage({ eventId }: { eventId: string }) {
  const event = useQuery({
    queryKey: ['sports-result', eventId],
    queryFn: () => fetchResultEvent(eventId),
    staleTime: 30 * 60_000,
  });
  const stats = useQuery({
    queryKey: ['sports-result-stats', eventId],
    queryFn: () => fetchEventStats(eventId),
    enabled: !!event.data,
    staleTime: 30 * 60_000,
  });
  const football = useQuery({
    queryKey: ['sports-football-match', eventId],
    queryFn: () => fetchFootballMatch(event.data!),
    enabled: !!event.data,
    staleTime: 30 * 60_000,
  });
  const result = event.data;
  const footballRows = football.data ? footballStatRows(football.data) : [];
  const theSportsStats = stats.data ?? [];
  const statsLoading =
    !!result &&
    (football.isPending || (footballRows.length === 0 && stats.isPending));

  return (
    <PageBody>
      <div data-ui="sports-result" className="max-w-4xl space-y-8">
        {event.isPending && (
          <div className="h-52 w-full animate-pulse rounded-3xl bg-white/5" />
        )}
        {event.isError && (
          <p className="text-sm text-[--muted]">{t`Could not load this match.`}</p>
        )}
        {!event.isPending && !event.isError && !result && (
          <p className="text-sm text-[--muted]">{t`This match was not found.`}</p>
        )}
        {result && (
          <>
            <div className="space-y-6 rounded-3xl border border-white/10 bg-gray-900/50 p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[--muted]">
                {result.leagueName && <span>{result.leagueName}</span>}
                {result.round !== null && (
                  <>
                    <span>·</span>
                    <span>
                      {t`Round`} {result.round}
                    </span>
                  </>
                )}
                <span>·</span>
                <span>
                  {resultFullDate(result.kickoff)} · {resultTime(result.kickoff)}
                </span>
                {result.venue && (
                  <>
                    <span>·</span>
                    <span>{result.venue}</span>
                  </>
                )}
                {football.data?.halfTimeHome !== undefined &&
                  football.data?.halfTimeAway !== undefined && (
                    <>
                      <span>·</span>
                      <span>
                        {t`HT`} {football.data.halfTimeHome}–
                        {football.data.halfTimeAway}
                      </span>
                    </>
                  )}
                {football.data?.referee && (
                  <>
                    <span>·</span>
                    <span>
                      {t`Referee`} {football.data.referee}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center justify-center gap-5 sm:gap-10">
                <div className="flex min-w-0 flex-1 flex-col items-center gap-3 text-center">
                  <ResultCrest
                    team={result.home}
                    className="h-20 w-20 sm:h-24 sm:w-24"
                  />
                  <div className="flex items-center justify-center gap-1">
                    <div className="text-lg font-bold leading-tight sm:text-2xl">
                      {result.home.name}
                    </div>
                    {result.home.slug && (
                      <FavouriteStar slug={result.home.slug} />
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-center">
                  <div className="text-5xl font-black leading-none tabular-nums sm:text-7xl">
                    {result.homeScore}
                    <span className="mx-2 text-white/30">–</span>
                    {result.awayScore}
                  </div>
                  <div className="mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white/80">
                    {result.status ?? 'FT'}
                  </div>
                </div>
                <div className="flex min-w-0 flex-1 flex-col items-center gap-3 text-center">
                  <ResultCrest
                    team={result.away}
                    className="h-20 w-20 sm:h-24 sm:w-24"
                  />
                  <div className="flex items-center justify-center gap-1">
                    <div className="text-lg font-bold leading-tight sm:text-2xl">
                      {result.away.name}
                    </div>
                    {result.away.slug && (
                      <FavouriteStar slug={result.away.slug} />
                    )}
                  </div>
                </div>
              </div>

              {result.videoUrl && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    data-ui="watch-highlights"
                    data-focus="own"
                    onClick={() =>
                      result.videoUrl &&
                      navigate(to.link(result.videoUrl, { name: t`Highlights` }))
                    }
                    className="group focus:outline-none"
                  >
                    <span
                      data-focus-frame
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 font-semibold text-black"
                    >
                      <BiPlay className="text-xl" />
                      {t`Watch highlights`}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <section className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[--muted]">
                {t`Match stats`}
              </h2>
              {statsLoading && (
                <div className="max-w-xl space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-9 animate-pulse rounded-xl bg-white/5"
                    />
                  ))}
                </div>
              )}
              {!statsLoading && footballRows.length > 0 && (
                <div className="max-w-xl space-y-4">
                  {footballRows.map((row) => (
                    <StatBar key={row.label} row={row} />
                  ))}
                </div>
              )}
              {!statsLoading &&
                footballRows.length > 0 &&
                theSportsStats.length > 0 && (
                  <div className="max-w-xl space-y-4 pt-2">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[--muted]">
                      {t`More stats`}
                    </h3>
                    {theSportsStats.map((row) => (
                      <StatBar key={row.label} row={row} />
                    ))}
                  </div>
                )}
              {!statsLoading && footballRows.length === 0 && stats.isError && (
                <p className="text-sm text-[--muted]">
                  {t`Could not load the match stats.`}
                </p>
              )}
              {!statsLoading &&
                footballRows.length === 0 &&
                !stats.isError &&
                theSportsStats.length === 0 && (
                  <p className="text-sm text-[--muted]">
                    {t`No match stats are available for this game.`}
                  </p>
                )}
              {!statsLoading &&
                footballRows.length === 0 &&
                theSportsStats.length > 0 && (
                  <div className="max-w-xl space-y-4">
                    {theSportsStats.map((row) => (
                      <StatBar key={row.label} row={row} />
                    ))}
                  </div>
                )}
            </section>
          </>
        )}
      </div>
    </PageBody>
  );
}
