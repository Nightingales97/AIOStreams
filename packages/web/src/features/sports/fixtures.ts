/**
 * Fixtures from the guide: which programmes are Premier League or Champions
 * League matches, and which channel copies carry each one.
 */
import type { BaseItemDto } from '../../lib/jellyfin/types';
import { TEAMS, slugForName, teamKey } from './team-data';

export type CompetitionId = 'pl' | 'ucl';

export interface Competition {
  id: CompetitionId;
  name: string;
}

export const COMPETITIONS: Record<CompetitionId, Competition> = {
  pl: { id: 'pl', name: 'Premier League' },
  ucl: { id: 'ucl', name: 'UEFA Champions League' },
};

/** The guide's channel groups that carry these competitions. */
export const SPORTS_GROUPS = ['Sky Sports', 'TNT Sports', 'Sports'];

export interface FixtureTeam {
  /** Slug of a known club, or a plain key for one the tables do not know. */
  key: string;
  /** What the tile prints. */
  name: string;
  /** Crest slug, when the club is known. */
  slug: string | null;
  /** True for a Premier League club: two of them make a league match. */
  pl: boolean;
}

export interface ParsedFixture {
  competition: CompetitionId;
  home: FixtureTeam;
  away: FixtureTeam;
  start: number;
  end: number;
}

export interface FixtureChannel {
  channel: BaseItemDto;
  /** 1 for Sky Sports or TNT Sports, else 0: the familiar UK broadcaster comes first. */
  tier: number;
  /** Higher is a better copy: 4K/UHD, then FHD, then HD, then the rest. */
  rank: number;
  /** The channel without its quality suffix, so its copies collapse to one. */
  base: string;
}

export interface Fixture extends ParsedFixture {
  key: string;
  /** Every channel carrying the fixture, best copy first. */
  channels: FixtureChannel[];
}

/** Shorter than this is highlights, a preview or a wrap-up, not the match. */
const MIN_MATCH_MS = 90 * 60_000;

/** Words in a title that mean it is not a live match. */
const NOT_A_MATCH =
  /\b(hlts?|highlights?|review|reload|netbusters|greatest|classic|retro|rewind|archive|stories|story|interview|show|magazine|fantasy|good\s+morning|preview|pre-?match|post-?match|build-?up|round-?up|goals?\s+show|goal\s+rush|weekend\s+live|soccer\s+special|match\s+of\s+the\s+day|motd|women'?s?|women|girls?|u\d{2}|academy|youth|documentary|best\s+of|top\s+10|podcast|awards|draw|press\s+conference)\b/i;

/** Live broadcasts say so in the title; anything else is a replay or an archive. */
const LIVE = /\blive\b/i;

/** Anything naming a women's competition or side, in the title or its description. */
const WOMENS_WORDS = /\b(women'?s?|ladies|uwcl|wsl|nwsl|girls)\b/i;

/** A team written as a women's side: "Arsenal W", "Chelsea Women". */
const WOMENS_TEAM = /(?:^|\s)(?:W|Women|Ladies)$/i;

/** Season or year tags mean a match from the archive, not one about to be played. */
const OLD_MATCH = /\b(?:\d{2}\/\d{2}|(?:19|20)\d{2})\b/;

/** Prefixes that name a different competition or sport. */
const OTHER_COMPETITION =
  /\b(efl|championship|league\s+(?:one|two)|spfl|scottish|fa\s+cup|carabao|league\s+cup|nations\s+league|friendly|nfl|nba|mlb|nhl|rugby|cricket|darts|snooker|racing|tennis|golf|boxing|ufc|mma|netball|basketball|hockey|handball|volleyball|badminton)\b/i;

const TEAM_SEPARATOR = /\s+(?:v|vs\.?|@)\s+/i;

function teamFromName(raw: string): FixtureTeam {
  const slug = slugForName(raw);
  if (slug) {
    const known = TEAMS[slug];
    return { key: slug, name: known.name, slug, pl: known.pl };
  }
  return {
    key: `other:${teamKey(raw).replace(/ /g, '-')}`,
    name: raw,
    slug: null,
    pl: false,
  };
}

function competitionOf(prefix: string): CompetitionId | null {
  const p = prefix.toLowerCase();
  if (/\bucl\b|champions\s+league/.test(p)) return 'ucl';
  if (/\bpl\b|premier\s+league|\bepl\b/.test(p)) return 'pl';
  return null;
}

function cleanTeamName(raw: string): string {
  return raw
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/[.,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * "Live FNF: Leeds United v Everton" -> prefix "Live FNF", teams. Null when
 * the title is not two teams: a show, a list, a match with a subtitle after it.
 */
function splitTitle(
  title: string
): { prefix: string; teams: [string, string] } | null {
  let rest = title;
  const prefixes: string[] = [];
  for (let i = 0; i < 3; i++) {
    const colon = rest.indexOf(':');
    if (colon <= 0 || colon > 32) break;
    prefixes.push(rest.slice(0, colon).trim());
    rest = rest.slice(colon + 1).trim();
  }
  if (!rest || /[:;]/.test(rest)) return null;
  const parts = rest.split(TEAM_SEPARATOR);
  if (parts.length !== 2) return null;
  const home = cleanTeamName(parts[0]);
  const away = cleanTeamName(parts[1]);
  if (!home || !away) return null;
  if (
    [home, away].some(
      (t) =>
        t.length > 28 ||
        t.split(' ').length > 4 ||
        WOMENS_TEAM.test(t)
    )
  ) {
    return null;
  }
  return { prefix: prefixes.join(' '), teams: [home, away] };
}

/** The fixture a guide programme is, or null when it is not one of ours. */
export function parseFixture(p: BaseItemDto): ParsedFixture | null {
  const title = (p.Name ?? '').replace(/\s+/g, ' ').trim();
  if (!title) return null;
  const start = Date.parse(p.StartDate ?? '');
  const end = Date.parse(p.EndDate ?? '');
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (end - start < MIN_MATCH_MS) return null;
  if (!LIVE.test(title)) return null;
  if (NOT_A_MATCH.test(title) || OLD_MATCH.test(title)) return null;
  if (WOMENS_WORDS.test(`${title} ${p.Overview ?? ''}`)) return null;

  const split = splitTitle(title);
  if (!split) return null;
  if (split.prefix && OTHER_COMPETITION.test(split.prefix)) return null;

  const home = teamFromName(split.teams[0]);
  const away = teamFromName(split.teams[1]);
  const announced = competitionOf(split.prefix);
  if (announced === 'ucl') {
    return { competition: 'ucl', home, away, start, end };
  }
  if (announced === 'pl') {
    return { competition: 'pl', home, away, start, end };
  }
  if (home.pl && away.pl) {
    return { competition: 'pl', home, away, start, end };
  }
  return null;
}

export function fixtureKey(f: ParsedFixture): string {
  return [f.competition, f.home.key, f.away.key, f.start].join('|');
}

/** A channel's name without its quality suffix or stream details. */
export function channelBase(name: string): string {
  return name
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+(?:4K\s+UHD|UHD|FHD|HD|SD)$/i, '')
    .trim();
}

export function channelRank(name: string): number {
  if (/\b(?:4k|uhd)\b/i.test(name)) return 4;
  if (/\bfhd\b/i.test(name)) return 3;
  if (/\bhd\b/i.test(name)) return 2;
  return 1;
}

const PREFERRED_BROADCASTERS = new Set(['Sky Sports', 'TNT Sports']);

/** Sky Sports and TNT Sports first, ahead of any other channel carrying the match. */
export function channelTier(channel: BaseItemDto): number {
  return (channel.Genres ?? []).some((genre) =>
    PREFERRED_BROADCASTERS.has(genre)
  )
    ? 1
    : 0;
}

/** A copy of a fixture on a channel comes before one on a lower-numbered channel. */
function byChannelNumber(a: BaseItemDto, b: BaseItemDto): number {
  return (a.ChannelNumber ?? '').localeCompare(b.ChannelNumber ?? '', undefined, {
    numeric: true,
  });
}

/** Fixtures found across the schedules, one per match, with every channel carrying it. */
export function buildFixtures(
  schedules: Map<string, BaseItemDto[]>,
  channels: Map<string, BaseItemDto>
): Fixture[] {
  const byKey = new Map<string, Fixture>();
  for (const [channelId, programmes] of schedules) {
    const channel = channels.get(channelId);
    if (!channel) continue;
    const name = channel.Name ?? '';
    for (const programme of programmes) {
      const parsed = parseFixture(programme);
      if (!parsed) continue;
      const key = fixtureKey(parsed);
      let fixture = byKey.get(key);
      if (!fixture) {
        fixture = { ...parsed, key, channels: [] };
        byKey.set(key, fixture);
      }
      if (fixture.channels.some((c) => c.channel.Id === channel.Id)) continue;
      fixture.channels.push({
        channel,
        tier: channelTier(channel),
        rank: channelRank(name),
        base: channelBase(name),
      });
    }
  }
  const fixtures = [...byKey.values()];
  for (const fixture of fixtures) {
    fixture.channels.sort(
      (a, b) =>
        b.tier - a.tier ||
        b.rank - a.rank ||
        byChannelNumber(a.channel, b.channel)
    );
  }
  fixtures.sort((a, b) => a.start - b.start);
  return fixtures;
}

/**
 * Every distinct channel carrying a fixture once, best copy first: the UHD,
 * FHD and HD copies of one channel collapse into its best.
 */
export function channelsOf(fixture: Fixture): FixtureChannel[] {
  const seen = new Set<string>();
  const out: FixtureChannel[] = [];
  for (const copy of fixture.channels) {
    const key = copy.base.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(copy);
  }
  return out;
}

/**
 * The channel to play for a fixture and how many distinct channels carry it.
 * Copies of one channel (UHD, FHD, HD) count once.
 */
export function copiesOf(fixture: Fixture): {
  primary: BaseItemDto | undefined;
  count: number;
  label: string;
} {
  const distinct = channelsOf(fixture);
  const best = distinct[0];
  if (!best) return { primary: undefined, count: 0, label: '' };
  return { primary: best.channel, count: distinct.length, label: best.base };
}
