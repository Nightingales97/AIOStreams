import { t } from '@lingui/core/macro';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@aiostreams/ui/core/styling';
import { PillTabs } from '@/components/pill-tabs';
import { CREST_URLS } from './crests';
import { FavouriteStar } from './favourite-button';
import { useFavourites } from './favourites';
import {
  buildLiveStandings,
  fetchLiveMatches,
  fetchPremierLeagueStandings,
  fetchUclStandings,
  RESULT_LEAGUES,
  seasonCode,
  type LiveTableRow,
  type ResultStandingRow,
} from './results';

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

const formClass: Record<string, string> = {
  W: 'bg-emerald-500/25 text-emerald-300',
  D: 'bg-white/10 text-white/70',
  L: 'bg-red-500/25 text-red-300',
};

const liveMinute = (minute: string) => (/^\d+$/.test(minute) ? `${minute}'` : minute);

type Zone = 'ucl' | 'uel' | 'uecl' | 'relegation';

/** Table zones: top four CL, fifth Europa, sixth Conference, bottom three down. */
function zoneFor(league: 'pl' | 'ucl', index: number, total: number): Zone | null {
  if (league !== 'pl' || total < 10) return null;
  if (index < 4) return 'ucl';
  if (index === 4) return 'uel';
  if (index === 5) return 'uecl';
  if (index >= total - 3) return 'relegation';
  return null;
}

const ZONE_ROW: Record<Zone, string> = {
  ucl: 'bg-sky-500/5',
  uel: 'bg-amber-500/5',
  uecl: 'bg-emerald-500/5',
  relegation: 'bg-red-500/5',
};

const ZONE_BORDER: Record<Zone, string> = {
  ucl: 'border-l-sky-400',
  uel: 'border-l-amber-400',
  uecl: 'border-l-emerald-400',
  relegation: 'border-l-red-400',
};

const ZONE_DOT: Record<Zone, string> = {
  ucl: 'bg-sky-400',
  uel: 'bg-amber-400',
  uecl: 'bg-emerald-400',
  relegation: 'bg-red-400',
};

/** The Premier League and Champions League tables, swappable above the table. */
export function SportsTableView() {
  const [league, setLeague] = React.useState<'pl' | 'ucl'>('pl');
  const code = seasonCode(Date.now());
  const season = useQuery({
    queryKey: ['sports-premier-league-table', code],
    queryFn: () => fetchPremierLeagueStandings(),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    enabled: league === 'pl',
  });
  const ucl = useQuery({
    queryKey: ['sports-ucl-table'],
    queryFn: () => fetchUclStandings(),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    enabled: league === 'ucl',
  });
  const live = useQuery({
    queryKey: ['sports-live-scores'],
    queryFn: () => fetchLiveMatches(),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const favourites = useFavourites();

  const base: ResultStandingRow[] =
    league === 'pl' ? (season.data ?? []) : (ucl.data ?? []);
  const leagueId =
    league === 'pl' ? RESULT_LEAGUES[0].apiId : RESULT_LEAGUES[1].apiId;
  const liveForLeague = React.useMemo(
    () => (live.data ?? []).filter((match) => match.leagueId === leagueId),
    [live.data, leagueId]
  );
  const rows = React.useMemo<LiveTableRow[]>(
    () => buildLiveStandings(base, liveForLeague),
    [base, liveForLeague]
  );
  const loading = league === 'pl' ? season.isPending : ucl.isPending;
  const failed = league === 'pl' ? season.isError : ucl.isError;

  return (
    <div data-ui="sports-table" className="space-y-4">
      <PillTabs
        pick="press"
        name="sports-table-league"
        options={[
          { value: 'pl' as const, label: t`Premier League` },
          { value: 'ucl' as const, label: t`Champions League` },
        ]}
        value={league}
        onChange={setLeague}
      />
      <h2 className="text-lg font-bold">
        {league === 'pl'
          ? t`Premier League table`
          : t`Champions League table`}
      </h2>
      {liveForLeague.length > 0 && (
        <p
          data-ui="live-table-note"
          className="flex items-center gap-2 text-xs font-semibold text-red-300"
        >
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-red-500" />
          {t`As it stands — live games count, updated every 30 seconds`}
        </p>
      )}
      {loading && (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      )}
      {!loading && failed && (
        <p className="text-sm text-[--muted]">{t`Could not load the table.`}</p>
      )}
      {!loading && !failed && rows.length === 0 && (
        <p className="text-sm text-[--muted]">{t`No table data yet.`}</p>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-gray-900/50">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.12em] text-[--muted]">
                <th className="px-3 py-2.5 text-start font-bold">{t`#`}</th>
                <th className="px-2 py-2.5 text-start font-bold">{t`Team`}</th>
                <th className="px-2 py-2.5 text-end font-bold">{t`P`}</th>
                <th className="hidden px-2 py-2.5 text-end font-bold sm:table-cell">
                  {t`W`}
                </th>
                <th className="hidden px-2 py-2.5 text-end font-bold sm:table-cell">
                  {t`D`}
                </th>
                <th className="hidden px-2 py-2.5 text-end font-bold sm:table-cell">
                  {t`L`}
                </th>
                <th className="hidden px-2 py-2.5 text-end font-bold md:table-cell">
                  {t`GF`}
                </th>
                <th className="hidden px-2 py-2.5 text-end font-bold md:table-cell">
                  {t`GA`}
                </th>
                <th className="px-2 py-2.5 text-end font-bold">{t`GD`}</th>
                <th className="px-3 py-2.5 text-end font-bold">{t`Pts`}</th>
                <th className="hidden px-3 py-2.5 text-end font-bold md:table-cell">
                  {t`Form`}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const mine = !!row.slug && favourites.includes(row.slug);
                const crest = row.slug ? CREST_URLS[row.slug] : row.badge;
                const zone = zoneFor(league, index, rows.length);
                return (
                  <tr
                    key={row.key}
                    data-ui="table-row"
                    data-zone={zone ?? undefined}
                    data-favourite={mine || undefined}
                    className={cn(
                      'border-t border-white/5',
                      zone && ZONE_ROW[zone],
                      mine && 'bg-brand-500/10'
                    )}
                  >
                    <td
                      className={cn(
                        'border-l-2 px-3 py-2 tabular-nums text-[--muted]',
                        zone ? ZONE_BORDER[zone] : 'border-l-transparent'
                      )}
                    >
                      <span className="inline-flex items-center gap-1">
                        {index + 1}
                        {row.movement !== 0 && (
                          <span
                            className={
                              row.movement > 0
                                ? 'text-[10px] font-bold text-emerald-400'
                                : 'text-[10px] font-bold text-red-400'
                            }
                          >
                            {row.movement > 0
                              ? `▲${row.movement}`
                              : `▼${-row.movement}`}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-2">
                        <span className="flex w-7 shrink-0 justify-center">
                          {row.slug && <FavouriteStar slug={row.slug} />}
                        </span>
                        {crest && (
                          <img
                            src={crest}
                            alt=""
                            className="h-5 w-5 shrink-0 object-contain"
                          />
                        )}
                        <span className="min-w-0 truncate font-semibold">
                          {row.name}
                        </span>
                        {row.live && (
                          <span
                            data-ui="live-chip"
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                          >
                            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                            {row.live.score}
                            {row.live.minute
                              ? ` ${liveMinute(row.live.minute)}`
                              : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums">
                      {row.played}
                    </td>
                    <td className="hidden px-2 py-2 text-end tabular-nums sm:table-cell">
                      {row.won}
                    </td>
                    <td className="hidden px-2 py-2 text-end tabular-nums sm:table-cell">
                      {row.drawn}
                    </td>
                    <td className="hidden px-2 py-2 text-end tabular-nums sm:table-cell">
                      {row.lost}
                    </td>
                    <td className="hidden px-2 py-2 text-end tabular-nums md:table-cell">
                      {row.goalsFor}
                    </td>
                    <td className="hidden px-2 py-2 text-end tabular-nums md:table-cell">
                      {row.goalsAgainst}
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums">
                      {signed(row.goalDifference)}
                    </td>
                    <td className="px-3 py-2 text-end font-bold tabular-nums">
                      {row.points}
                    </td>
                    <td className="hidden px-3 py-2 md:table-cell">
                      <div className="flex justify-end gap-1">
                        {row.form.map((result, i) => (
                          <span
                            key={i}
                            className={cn(
                              'inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold',
                              formClass[result]
                            )}
                          >
                            {result}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {league === 'pl' && rows.length > 0 && (
        <div
          data-ui="table-legend"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[--muted]"
        >
          {(
            [
              ['ucl', t`Champions League`],
              ['uel', t`Europa League`],
              ['uecl', t`Conference League`],
              ['relegation', t`Relegation`],
            ] as [Zone, string][]
          ).map(([zone, label]) => (
            <span key={zone} className="inline-flex items-center gap-1.5">
              <span
                className={cn('inline-block h-2 w-2 rounded-full', ZONE_DOT[zone])}
              />
              {label}
            </span>
          ))}
        </div>
      )}
      <p className="text-xs text-[--muted]">
        {league === 'pl'
          ? t`From football-data.co.uk — tap a star to follow a team.`
          : t`From TheSportsDB results — tap a star to follow a team.`}
      </p>
    </div>
  );
}
