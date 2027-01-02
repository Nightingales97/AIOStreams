import { t } from '@lingui/core/macro';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@aiostreams/ui/modal';
import { PageBody, PageHeader } from '@/components/shell/page';
import { PillTabs } from '@/components/pill-tabs';
import { navigate, to } from '@/lib/paths';
import { useSession } from '@/lib/jellyfin/session';
import { useKey } from '@/lib/jellyfin/queries';
import type {
  BaseItemDto,
  BaseItemDtoQueryResult,
} from '@/lib/jellyfin/types';
import { useNow } from '@/features/live-tv/live-tv';
import { useVersionPicker } from '@/features/versions/version-picker';
import {
  buildFixtures,
  channelsOf,
  COMPETITIONS,
  copiesOf,
  snapFixturesToOfficial,
  SPORTS_GROUPS,
  type Fixture,
  type FixtureTeam,
} from '@/features/sports/fixtures';
import { CREST_URLS } from '@/features/sports/crests';
import { useFavourites } from '@/features/sports/favourites';
import { fetchOfficialFixtures, fetchLiveMatches } from '@/features/sports/results';
import { SportsResultsView } from '@/features/sports/results-view';
import { SportsTableView } from '@/features/sports/table-view';
import { cn } from '@aiostreams/ui/core/styling';
import stadiumPl from '@/features/sports/assets/stadium-pl.jpg';
import stadiumUcl from '@/features/sports/assets/stadium-ucl.jpg';

const DAY_MS = 86_400_000;
/** How many days of guide the page asks for. */
const HORIZON_DAYS = 4;
const CHANNEL_PAGE = 500;
const SCHEDULE_BATCH = 60;

const SPORT_GROUPS = new Set(SPORTS_GROUPS);

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function startOfDay(at: number): number {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayOffset(at: number, now: number): number {
  return Math.round((startOfDay(at) - startOfDay(now)) / DAY_MS);
}

function dayName(at: number, now: number): string {
  const offset = dayOffset(at, now);
  if (offset === 0) return t`Today`;
  if (offset === 1) return t`Tomorrow`;
  return new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(at);
}

function headingName(day: number, now: number): string {
  const offset = dayOffset(day, now);
  if (offset === 0) return t`Today`;
  if (offset === 1) return t`Tomorrow`;
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(day);
}

/** The channels in the guide's sports groups, where football's live matches sit. */
function useSportsChannels() {
  const { client, user } = useSession();
  const key = useKey();
  return useQuery({
    queryKey: [...key, 'sports-channels'],
    queryFn: async () => {
      const found = new Map<string, BaseItemDto>();
      let startIndex = 0;
      for (let page = 0; page < 8; page++) {
        const result = await client.get<BaseItemDtoQueryResult>(
          '/LiveTv/Channels',
          {
            userId: user.Id,
            StartIndex: startIndex,
            Limit: CHANNEL_PAGE,
            AddCurrentProgram: false,
            EnableTotalRecordCount: true,
          }
        );
        const items = result.Items ?? [];
        for (const item of items) if (item.Id) found.set(item.Id, item);
        startIndex += items.length;
        if (!items.length || startIndex >= (result.TotalRecordCount ?? 0)) break;
      }
      return [...found.values()].filter((channel) =>
        (channel.Genres ?? []).some((genre) => SPORT_GROUPS.has(genre))
      );
    },
    staleTime: 10 * 60_000,
  });
}

/** Programmes on those channels from the start of today through the horizon. */
function useSportsProgrammes(channelIds: string[], from: number, to: number) {
  const { client, user } = useSession();
  const key = useKey();
  return useQuery({
    queryKey: [...key, 'sports-programmes', from, to, channelIds.join(',')],
    queryFn: async () => {
      const byChannel = new Map<string, BaseItemDto[]>();
      for (let i = 0; i < channelIds.length; i += SCHEDULE_BATCH) {
        const result = await client.post<BaseItemDtoQueryResult>(
          '/LiveTv/Programs',
          {
            UserId: user.Id,
            ChannelIds: channelIds.slice(i, i + SCHEDULE_BATCH),
            MinEndDate: new Date(from).toISOString(),
            MaxStartDate: new Date(to).toISOString(),
            SortBy: ['StartDate'],
            Fields: ['Overview', 'Genres'],
          }
        );
        for (const programme of result.Items ?? []) {
          if (!programme.ChannelId) continue;
          const list = byChannel.get(programme.ChannelId) ?? [];
          list.push(programme);
          byChannel.set(programme.ChannelId, list);
        }
      }
      return byChannel;
    },
    enabled: channelIds.length > 0,
    staleTime: 5 * 60_000,
  });
}

const TEAM_SIZES: [number, string][] = [
  [12, '5.4cqw'],
  [15, '5.0cqw'],
  [18, '4.6cqw'],
];

function teamSize(name: string): string {
  for (const [limit, size] of TEAM_SIZES) if (name.length <= limit) return size;
  return '4.1cqw';
}

function Crest({ team }: { team: FixtureTeam }) {
  const url = team.slug ? CREST_URLS[team.slug] : undefined;
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className="shrink-0 object-contain"
        style={{
          height: '15.5cqw',
          maxWidth: '18cqw',
          filter: 'drop-shadow(0 6px 14px rgba(0,0,0,.55))',
        }}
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
    <div
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{
        width: '14cqw',
        height: '14cqw',
        fontSize: '5cqw',
        background: `hsl(${hash} 45% 30%)`,
      }}
    >
      {initials}
    </div>
  );
}

function FixtureTile({
  fixture,
  now,
  favourite,
  liveScore,
}: {
  fixture: Fixture;
  now: number;
  favourite?: boolean;
  liveScore?: { home: number; away: number; minute?: string };
}) {
  const picker = useVersionPicker();
  const live = fixture.start <= now && now < fixture.end;
  const competition = COMPETITIONS[fixture.competition];
  const channels = channelsOf(fixture);
  const { label } = copiesOf(fixture);
  const others = channels.length - 1;
  const [chooserOpen, setChooserOpen] = React.useState(false);
  const background = fixture.competition === 'ucl' ? stadiumUcl : stadiumPl;
  const { home, away } = fixture;
  const size = [teamSize(home.name), teamSize(away.name)].sort(
    (a, b) => parseFloat(a) - parseFloat(b)
  )[0];

  const minuteLabel = liveScore?.minute
    ? /^\d+$/.test(liveScore.minute)
      ? `${liveScore.minute}'`
      : liveScore.minute
    : undefined;

  return (
    <>
      <div className="relative" style={{ containerType: 'inline-size' }}>
        <button
          type="button"
          data-ui="fixture-tile"
          data-live={live || undefined}
          data-focus="own"
          onClick={() => setChooserOpen(true)}
          className="group relative block w-full min-w-0 text-start focus:outline-none"
        >
          <div
            data-focus-frame
            className={cn(
              'relative aspect-video w-full overflow-hidden rounded-2xl bg-gray-900 ring-1',
              favourite ? 'ring-amber-400/60' : 'ring-white/10'
            )}
          >
        <div
          className="absolute inset-0 scale-[1.03] bg-cover bg-center"
          style={{
            backgroundImage: `url("${background}")`,
            ...(fixture.competition === 'ucl'
              ? { filter: 'hue-rotate(205deg) saturate(.85) brightness(.92)' }
              : {}),
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 50% 46%, rgba(4,7,12,.30) 0%, rgba(4,7,12,.52) 55%, rgba(4,7,12,.84) 100%), linear-gradient(180deg, rgba(4,7,12,.35) 0%, rgba(4,7,12,.18) 35%, rgba(4,7,12,.78) 100%)',
          }}
        />

        <div
          className={
            live
              ? 'absolute flex items-center gap-2 rounded-full bg-red-600 font-bold uppercase tracking-wide text-white'
              : 'absolute flex items-center gap-2 rounded-full border border-white/10 bg-black/70 font-semibold text-white'
          }
          style={{
            top: '4.2cqw',
            left: '4.2cqw',
            padding: '1.5cqw 2.6cqw',
            fontSize: '2.5cqw',
          }}
        >
          {live ? (
            <>
              <span className="inline-block animate-pulse rounded-full bg-white" style={{ width: '1.8cqw', height: '1.8cqw' }} />
              {t`Live`}
              {minuteLabel && (
                <span className="font-semibold tabular-nums">{minuteLabel}</span>
              )}
            </>
          ) : (
            `${dayName(fixture.start, now)} ${timeFormat.format(fixture.start)}`
          )}
        </div>

        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ gap: '2.6cqw', padding: '0 4cqw' }}
        >
          <Crest team={home} />
          <div className="min-w-0 text-center">
            <div
              className="font-semibold text-white/70"
              style={{ fontSize: '2.35cqw', marginBottom: '1.6cqw' }}
            >
              {competition.name}
            </div>
            <div
              className="overflow-hidden font-black uppercase leading-tight text-white"
              style={{
                fontSize: size,
                textShadow: '0 2px 14px rgba(0,0,0,.65)',
              }}
            >
              {home.name}
            </div>
            <div
              className="overflow-hidden font-black uppercase leading-tight text-white"
              style={{
                fontSize: size,
                textShadow: '0 2px 14px rgba(0,0,0,.65)',
              }}
            >
              {away.name}
            </div>
            {live && liveScore && (
              <div
                data-ui="fixture-live-score"
                className="font-black leading-none tabular-nums text-white"
                style={{
                  fontSize: '4.6cqw',
                  marginTop: '1.1cqw',
                  textShadow: '0 2px 14px rgba(0,0,0,.75)',
                }}
              >
                {liveScore.home}
                <span className="mx-[1.2cqw] font-bold text-white/45">–</span>
                {liveScore.away}
              </div>
            )}
          </div>
          <Crest team={away} />
        </div>

        {live && (
          <div
            className="absolute inset-x-0 bottom-0 bg-black/45"
            style={{ height: '1.2cqw' }}
          >
            <div
              className="h-full bg-red-500"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    ((now - fixture.start) / (fixture.end - fixture.start)) * 100
                  )
                )}%`,
              }}
            />
          </div>
        )}
          </div>
        </button>

        {label && (
          <div
            className="pointer-events-none absolute z-[2] flex max-w-[46%] items-center gap-1.5 truncate rounded-full border border-white/10 bg-black/55 font-medium text-white/80"
            style={{
              top: '4.2cqw',
              right: '4.2cqw',
              padding: '1.5cqw 2.4cqw',
              fontSize: '2.1cqw',
            }}
          >
            <span className="max-w-[34cqw] truncate">{label}</span>
            {others > 0 && (
              <span className="font-semibold text-white">+{others}</span>
            )}
          </div>
        )}
      </div>

      <Modal
        data-ui="dialog"
        data-name="fixture-channels"
        open={chooserOpen}
        onOpenChange={setChooserOpen}
        title={`${home.name} v ${away.name}`}
        description={t`Channels showing this match`}
        contentClass="max-w-lg"
      >
        <div className="space-y-1">
          {channels.map((copy, index) => (
            <button
              key={copy.channel.Id}
              type="button"
              data-ui="fixture-channel-option"
              data-focus="own"
              onClick={() => {
                setChooserOpen(false);
                picker.play(copy.channel);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start hover:bg-white/5 focus-visible:bg-white/5"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {copy.base}
                </span>
                <span className="block truncate text-xs text-[--muted]">
                  {copy.channel.Name}
                </span>
              </span>
              {index === 0 && (
                <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-xs text-[--muted]">
                  {t`Best`}
                </span>
              )}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

export function SportsPage({ tab }: { tab?: string }) {
  const view =
    tab === 'results' ? 'results' : tab === 'table' ? 'table' : 'fixtures';
  return (
    <PageBody>
      <PageHeader
        title={t`Sports`}
        beside={
          <span className="text-sm text-[--muted]">
            {t`Premier League · Champions League`}
          </span>
        }
        bar={
          <PillTabs
            pick="press"
            name="sports-view"
            options={[
              { value: 'fixtures' as const, label: t`Fixtures` },
              { value: 'results' as const, label: t`Results` },
              { value: 'table' as const, label: t`Table` },
            ]}
            value={view}
            onChange={(next) => navigate(to.sports(next), { replace: true })}
          />
        }
      />
      {view === 'results' ? (
        <SportsResultsView />
      ) : view === 'table' ? (
        <SportsTableView />
      ) : (
        <SportsFixtures />
      )}
    </PageBody>
  );
}

function SportsFixtures() {
  const now = useNow();
  const channels = useSportsChannels();
  const byId = React.useMemo(
    () => new Map((channels.data ?? []).map((c) => [c.Id!, c])),
    [channels.data]
  );
  const ids = React.useMemo(() => [...byId.keys()], [byId]);
  const from = startOfDay(now);
  const to = from + HORIZON_DAYS * DAY_MS;
  const programmes = useSportsProgrammes(ids, from, to);
  const official = useQuery({
    queryKey: ['sports-official-fixtures'],
    queryFn: fetchOfficialFixtures,
    staleTime: 10 * 60_000,
  });
  const liveScores = useQuery({
    queryKey: ['sports-live-scores'],
    queryFn: fetchLiveMatches,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const liveByFixture = React.useMemo(() => {
    const map = new Map<
      string,
      { home: number; away: number; minute?: string }
    >();
    const leagueOf: Record<string, string> = { '4328': 'pl', '4480': 'ucl' };
    for (const match of liveScores.data ?? []) {
      const competition = leagueOf[match.leagueId];
      if (!competition) continue;
      const minute = match.minute ? { minute: match.minute } : {};
      map.set(`${competition}|${match.homeKey}|${match.awayKey}`, {
        home: match.homeScore,
        away: match.awayScore,
        ...minute,
      });
      map.set(`${competition}|${match.awayKey}|${match.homeKey}`, {
        home: match.awayScore,
        away: match.homeScore,
        ...minute,
      });
    }
    return map;
  }, [liveScores.data]);

  const rawFixtures = React.useMemo(
    () => buildFixtures(programmes.data ?? new Map(), byId),
    [programmes.data, byId]
  );
  const fixtures = React.useMemo(
    () => snapFixturesToOfficial(rawFixtures, official.data ?? []),
    [rawFixtures, official.data]
  );
  const favourites = useFavourites();
  const mine = (fixture: Fixture) =>
    (!!fixture.home.slug && favourites.includes(fixture.home.slug)) ||
    (!!fixture.away.slug && favourites.includes(fixture.away.slug));
  const favouriteFixtures = fixtures.filter(mine);
  const rest = fixtures.filter((fixture) => !mine(fixture));
  const live = rest.filter((f) => f.start <= now && now < f.end);
  const upcoming = rest.filter((f) => f.start > now);
  const byDay = new Map<number, Fixture[]>();
  for (const fixture of upcoming) {
    const day = startOfDay(fixture.start);
    const list = byDay.get(day) ?? [];
    list.push(fixture);
    byDay.set(day, list);
  }
  const sections: { title: string; fixtures: Fixture[] }[] = [
    ...(favouriteFixtures.length
      ? [{ title: t`Your teams`, fixtures: favouriteFixtures }]
      : []),
    ...(live.length ? [{ title: t`On now`, fixtures: live }] : []),
    ...[...byDay.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([day, list]) => ({ title: headingName(day, now), fixtures: list })),
  ];
  const loading =
    channels.isPending || (ids.length > 0 && programmes.isPending);
  const failed = channels.isError || programmes.isError;

  return (
    <div data-ui="sports-page" className="space-y-8">
        {failed && (
          <p className="text-sm text-[--muted]">
            {t`Could not load the guide for the Sports page.`}
          </p>
        )}
        {!failed && loading && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="aspect-video w-full animate-pulse rounded-2xl bg-white/5"
              />
            ))}
          </div>
        )}
        {!failed && !loading && sections.length === 0 && (
          <p className="text-sm text-[--muted]">
            {t`No Premier League or Champions League fixtures in the guide right now.`}
          </p>
        )}
        {!failed &&
          sections.map((section) => (
            <section key={section.title} className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[--muted]">
                {section.title}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {section.fixtures.map((fixture) => (
                  <FixtureTile
                    key={fixture.key}
                    fixture={fixture}
                    now={now}
                    favourite={mine(fixture)}
                    liveScore={liveByFixture.get(
                      `${fixture.competition}|${fixture.home.key}|${fixture.away.key}`
                    )}
                  />
                ))}
              </div>
            </section>
          ))}
    </div>
  );
}
