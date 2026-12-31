import { t } from '@lingui/core/macro';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@aiostreams/ui/button';
import { cn } from '@aiostreams/ui/core/styling';
import { navigate, to } from '@/lib/paths';
import { CREST_URLS } from './crests';
import { useFavourites } from './favourites';
import {
  fetchLatestRound,
  fetchRoundResults,
  RESULT_LEAGUES,
  type ResultEvent,
  type ResultLeague,
  type ResultTeam,
} from './results';

const MAX_EARLIER_ROUNDS = 3;

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const fullDateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export const resultDate = (kickoff: number) => dateFormat.format(kickoff);
export const resultFullDate = (kickoff: number) =>
  fullDateFormat.format(kickoff);
export const resultTime = (kickoff: number) => timeFormat.format(kickoff);

/** A result team's crest: bundled first, TheSportsDB's badge second, initials last. */
export function ResultCrest({
  team,
  className,
}: {
  team: ResultTeam;
  className?: string;
}) {
  const url = (team.slug ? CREST_URLS[team.slug] : undefined) ?? team.badge;
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className={cn('shrink-0 object-contain', className ?? 'h-9 w-9')}
      />
    );
  }
  const initials = team.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();
  let hash = 0;
  for (const ch of team.name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white',
        className ?? 'h-9 w-9'
      )}
      style={{ background: `hsl(${hash} 45% 30%)` }}
    >
      {initials}
    </span>
  );
}

function ResultTile({ result }: { result: ResultEvent }) {
  const favourites = useFavourites();
  const mine = [result.home.slug, result.away.slug].some(
    (slug) => !!slug && favourites.includes(slug)
  );
  return (
    <button
      type="button"
      data-ui="result-tile"
      data-favourite={mine || undefined}
      data-focus="own"
      onClick={() => navigate(to.sportsResult(result.id))}
      className="group block w-full min-w-0 text-start focus:outline-none"
    >
      <div
        data-focus-frame
        className={cn(
          'rounded-2xl border border-white/10 bg-gray-900/60 p-4 transition-colors hover:bg-gray-900',
          mine && 'border-amber-400/50 ring-1 ring-amber-400/30'
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <ResultCrest team={result.home} />
            <span className="min-w-0 truncate font-semibold">
              {result.home.name}
            </span>
          </div>
          <div className="shrink-0 text-center text-2xl font-black leading-none tabular-nums">
            {result.homeScore}
            <span className="mx-1.5 font-bold text-white/35">–</span>
            {result.awayScore}
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5 text-end">
            <span className="min-w-0 truncate font-semibold">
              {result.away.name}
            </span>
            <ResultCrest team={result.away} />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-[--muted]">
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white/85">
            {result.status ?? 'FT'}
          </span>
          <span>{resultDate(result.kickoff)}</span>
          {result.venue && <span className="truncate">· {result.venue}</span>}
        </div>
      </div>
    </button>
  );
}

function RoundBlock({
  league,
  round,
  season,
}: {
  league: ResultLeague;
  round: number;
  season?: string;
}) {
  const results = useQuery({
    queryKey: ['sports-round', league.id, round, season ?? ''],
    queryFn: () => fetchRoundResults(league, round, season),
    staleTime: 10 * 60_000,
  });
  return (
    <div data-ui="results-round" className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[--muted]">
        {t`Round`} {round}
      </h3>
      {results.isPending && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[92px] animate-pulse rounded-2xl bg-white/5"
            />
          ))}
        </div>
      )}
      {results.isError && (
        <p className="text-sm text-[--muted]">
          {t`Could not load this round's results.`}
        </p>
      )}
      {results.data && results.data.length === 0 && (
        <p className="text-sm text-[--muted]">
          {t`No finished matches in this round yet.`}
        </p>
      )}
      {results.data && results.data.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {results.data.map((result) => (
            <ResultTile key={result.id} result={result} />
          ))}
        </div>
      )}
    </div>
  );
}

function LeagueResults({ league }: { league: ResultLeague }) {
  const [earlier, setEarlier] = React.useState(0);
  const latest = useQuery({
    queryKey: ['sports-latest-round', league.id],
    queryFn: () => fetchLatestRound(league),
    staleTime: 5 * 60_000,
  });
  const baseRound = latest.data?.round;
  const season = latest.data?.season;
  const rounds = React.useMemo(() => {
    if (baseRound === undefined) return [];
    return Array.from({ length: earlier + 1 }, (_, i) => baseRound - i).filter(
      (round) => round > 0
    );
  }, [baseRound, earlier]);
  const canEarlier =
    baseRound !== undefined &&
    earlier < MAX_EARLIER_ROUNDS &&
    baseRound - earlier - 1 > 0;

  return (
    <section data-ui="results-league" className="space-y-4">
      <h2 className="text-lg font-bold">{league.name}</h2>
      {latest.isPending && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[92px] animate-pulse rounded-2xl bg-white/5"
            />
          ))}
        </div>
      )}
      {latest.isError && (
        <p className="text-sm text-[--muted]">
          {t`Could not load recent results.`}
        </p>
      )}
      {latest.data === null && (
        <p className="text-sm text-[--muted]">{t`No results to show yet.`}</p>
      )}
      {rounds.map((round) => (
        <RoundBlock
          key={round}
          league={league}
          round={round}
          season={season}
        />
      ))}
      {canEarlier && (
        <Button
          size="xs"
          intent="gray-basic"
          className="rounded-full"
          onClick={() => setEarlier((n) => n + 1)}
        >
          {t`Show earlier rounds`}
        </Button>
      )}
    </section>
  );
}

/** Recent Premier League and Champions League results, one card per match. */
export function SportsResultsView() {
  return (
    <div data-ui="sports-results" className="space-y-10">
      {RESULT_LEAGUES.map((league) => (
        <LeagueResults key={league.id} league={league} />
      ))}
    </div>
  );
}
