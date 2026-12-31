import { t } from '@lingui/core/macro';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@aiostreams/ui/core/styling';
import { PillTabs } from '@/components/pill-tabs';
import { CREST_URLS } from './crests';
import { FavouriteStar } from './favourite-button';
import { useFavourites } from './favourites';
import {
  computeStandings,
  fetchFootballSeason,
  fetchUclStandings,
  seasonCode,
} from './results';

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

const formClass: Record<string, string> = {
  W: 'bg-emerald-500/25 text-emerald-300',
  D: 'bg-white/10 text-white/70',
  L: 'bg-red-500/25 text-red-300',
};

interface TableRow {
  key: string;
  slug: string | null;
  name: string;
  badge?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

/** The Premier League and Champions League tables, swappable above the table. */
export function SportsTableView() {
  const [league, setLeague] = React.useState<'pl' | 'ucl'>('pl');
  const code = seasonCode(Date.now());
  const season = useQuery({
    queryKey: ['sports-football-season', code],
    queryFn: () => fetchFootballSeason(code),
    staleTime: 30 * 60_000,
    enabled: league === 'pl',
  });
  const ucl = useQuery({
    queryKey: ['sports-ucl-table'],
    queryFn: () => fetchUclStandings(),
    staleTime: 30 * 60_000,
    enabled: league === 'ucl',
  });
  const favourites = useFavourites();

  const plRows = React.useMemo<TableRow[]>(
    () =>
      computeStandings(season.data ?? []).map((row) => ({
        ...row,
        key: row.slug,
        badge: undefined,
      })),
    [season.data]
  );
  const rows: TableRow[] =
    league === 'pl' ? plRows : ((ucl.data ?? []) as TableRow[]);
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
                return (
                  <tr
                    key={row.key}
                    data-ui="table-row"
                    data-favourite={mine || undefined}
                    className={cn(
                      'border-t border-white/5',
                      mine && 'bg-brand-500/10'
                    )}
                  >
                    <td className="px-3 py-2 tabular-nums text-[--muted]">
                      {index + 1}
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
                        <span className="truncate font-semibold">
                          {row.name}
                        </span>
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
      <p className="text-xs text-[--muted]">
        {league === 'pl'
          ? t`From football-data.co.uk — tap a star to follow a team.`
          : t`From TheSportsDB results — tap a star to follow a team.`}
      </p>
    </div>
  );
}
