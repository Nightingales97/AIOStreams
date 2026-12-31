/**
 * Recent results from TheSportsDB's free API: scores, YouTube highlights and
 * match stats. Requests are cached in the device's storage, because the free
 * key allows only a few requests at a time.
 */
import { storage } from '../../lib/storage';
import { TEAMS, slugForName, teamKey } from './team-data';

const API = 'https://www.thesportsdb.com/api/v1/json/123';
const CACHE_PREFIX = 'aiostreams-sports-results';

export type ResultLeagueId = 'pl' | 'ucl';

export interface ResultLeague {
  id: ResultLeagueId;
  /** TheSportsDB's league id. */
  apiId: string;
  name: string;
}

export const RESULT_LEAGUES: ResultLeague[] = [
  { id: 'pl', apiId: '4328', name: 'Premier League' },
  { id: 'ucl', apiId: '4480', name: 'UEFA Champions League' },
];

export interface ResultTeam {
  key: string;
  name: string;
  /** Crest slug when the club is one we bundle, else null. */
  slug: string | null;
  /** TheSportsDB's badge for a club without a bundled crest. */
  badge?: string;
}

export interface ResultEvent {
  id: string;
  leagueName?: string;
  round: number | null;
  kickoff: number;
  season?: string;
  home: ResultTeam;
  away: ResultTeam;
  homeScore: number;
  awayScore: number;
  venue?: string;
  videoUrl?: string;
  status?: string;
}

export interface StatRow {
  label: string;
  home: number;
  away: number;
}

type RawEvent = Record<string, unknown>;

function str(raw: RawEvent, key: string): string | undefined {
  const value = raw[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function num(raw: RawEvent, key: string): number | null {
  const value = raw[key];
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseKickoff(raw: RawEvent): number {
  const stamp = str(raw, 'strTimestamp');
  if (stamp) {
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(stamp);
    const at = Date.parse(hasZone ? stamp : `${stamp}Z`);
    if (Number.isFinite(at)) return at;
  }
  const day = str(raw, 'dateEvent');
  if (day) {
    const at = Date.parse(`${day}T00:00:00Z`);
    if (Number.isFinite(at)) return at;
  }
  return NaN;
}

function teamOf(name: string, badge: string | undefined): ResultTeam {
  const slug = slugForName(name);
  if (slug) {
    return { key: slug, name: TEAMS[slug].name, slug };
  }
  return {
    key: `other:${teamKey(name).replace(/ /g, '-')}`,
    name,
    slug: null,
    ...(badge ? { badge } : {}),
  };
}

/** A finished event from TheSportsDB, or null when it has no final score. */
export function parseResultEvent(raw: RawEvent): ResultEvent | null {
  const id = str(raw, 'idEvent');
  const homeName = str(raw, 'strHomeTeam');
  const awayName = str(raw, 'strAwayTeam');
  const homeScore = num(raw, 'intHomeScore');
  const awayScore = num(raw, 'intAwayScore');
  if (!id || !homeName || !awayName || homeScore === null || awayScore === null)
    return null;
  const kickoff = parseKickoff(raw);
  if (!Number.isFinite(kickoff)) return null;
  const home = teamOf(homeName, str(raw, 'strHomeTeamBadge'));
  const away = teamOf(awayName, str(raw, 'strAwayTeamBadge'));
  const leagueName = str(raw, 'strLeague');
  const season = str(raw, 'strSeason');
  const venue = str(raw, 'strVenue');
  const videoUrl = str(raw, 'strVideo');
  const status = str(raw, 'strStatus');
  return {
    id,
    round: num(raw, 'intRound'),
    kickoff,
    home,
    away,
    homeScore,
    awayScore,
    ...(leagueName ? { leagueName } : {}),
    ...(season ? { season } : {}),
    ...(venue ? { venue } : {}),
    ...(videoUrl ? { videoUrl } : {}),
    ...(status ? { status } : {}),
  };
}

/** The numeric rows of a `lookupeventstats` answer. */
export function parseStatRows(body: unknown): StatRow[] {
  const rows = (body as { eventstats?: unknown } | null)?.eventstats;
  if (!Array.isArray(rows)) return [];
  const out: StatRow[] = [];
  for (const raw of rows as RawEvent[]) {
    const label = str(raw, 'strStat');
    const home = num(raw, 'intHome');
    const away = num(raw, 'intAway');
    if (label && home !== null && away !== null) {
      out.push({ label, home, away });
    }
  }
  return out;
}

interface Cached<T> {
  at: number;
  data: T;
}

const inFlight = new Map<string, Promise<unknown>>();

async function cachedJson<T>(
  key: string,
  url: string,
  ttlMs: number,
  pick: (body: unknown) => T
): Promise<T> {
  const cacheKey = `${CACHE_PREFIX}:${key}`;
  const hit = storage.get<Cached<T>>(cacheKey);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  const running = inFlight.get(cacheKey);
  if (running) return running as Promise<T>;
  const task = (async () => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`TheSportsDB ${response.status}`);
      const body: unknown = await response.json();
      const data = pick(body);
      storage.set(cacheKey, { at: Date.now(), data } satisfies Cached<T>);
      return data;
    } catch (error) {
      if (hit) return hit.data;
      throw error;
    } finally {
      inFlight.delete(cacheKey);
    }
  })();
  inFlight.set(cacheKey, task);
  return task;
}

function eventsOf(body: unknown): RawEvent[] {
  const events = (body as { events?: unknown } | null)?.events;
  return Array.isArray(events) ? (events as RawEvent[]) : [];
}

/** The round of the most recently finished match in a league. */
export async function fetchLatestRound(
  league: ResultLeague
): Promise<{ round: number; season?: string } | null> {
  const event = await cachedJson(
    `latest:${league.id}`,
    `${API}/eventspastleague.php?id=${league.apiId}`,
    10 * 60_000,
    (body) => eventsOf(body)[0] ?? null
  );
  if (!event) return null;
  const round = num(event, 'intRound');
  if (round === null) return null;
  const season = str(event, 'strSeason');
  return { round, ...(season ? { season } : {}) };
}

export async function fetchRoundResults(
  league: ResultLeague,
  round: number,
  season?: string
): Promise<ResultEvent[]> {
  const s = season ?? '';
  const body = await cachedJson(
    `round:${league.id}:${round}:${s}`,
    `${API}/eventsround.php?id=${league.apiId}&r=${round}&s=${encodeURIComponent(s)}`,
    30 * 60_000,
    (value) => value
  );
  return eventsOf(body)
    .map(parseResultEvent)
    .filter((e): e is ResultEvent => !!e)
    .sort((a, b) => a.kickoff - b.kickoff);
}

export async function fetchResultEvent(
  eventId: string
): Promise<ResultEvent | null> {
  const event = await cachedJson(
    `event:${eventId}`,
    `${API}/lookupevent.php?id=${encodeURIComponent(eventId)}`,
    12 * 60 * 60_000,
    (body) => eventsOf(body)[0] ?? null
  );
  return event ? parseResultEvent(event) : null;
}

export async function fetchEventStats(eventId: string): Promise<StatRow[]> {
  return cachedJson(
    `stats:${eventId}`,
    `${API}/lookupeventstats.php?id=${encodeURIComponent(eventId)}`,
    24 * 60 * 60_000,
    parseStatRows
  );
}

/**
 * football-data.co.uk publishes a CSV per season with team match stats
 * (xG, shots, corners, cards). The site sends no CORS headers, so a daily
 * GitHub workflow in this fork copies each season to JSON on the
 * `sports-data` branch, which is fetched here.
 */
const FOOTBALL_DATA_RAW =
  'https://raw.githubusercontent.com/Nightingales97/AIOStreams/sports-data/stats';

/** football-data.co.uk's season code for a date: "2627" for 2026-27. */
export function seasonCode(at: number): string {
  const date = new Date(at);
  const year = date.getFullYear();
  // July starts a new season.
  const start = date.getMonth() >= 6 ? year : year - 1;
  return `${String(start % 100).padStart(2, '0')}${String((start + 1) % 100).padStart(2, '0')}`;
}

export interface FootballMatch {
  /** YYYY-MM-DD */
  date: string;
  homeKey: string;
  awayKey: string;
  homeGoals?: number;
  awayGoals?: number;
  halfTimeHome?: number;
  halfTimeAway?: number;
  homeXg?: number;
  awayXg?: number;
  homeShots?: number;
  awayShots?: number;
  homeOnTarget?: number;
  awayOnTarget?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeFouls?: number;
  awayFouls?: number;
  homeYellow?: number;
  awayYellow?: number;
  homeRed?: number;
  awayRed?: number;
  referee?: string;
}

function footballKey(name: string): string {
  return slugForName(name) ?? `other:${teamKey(name).replace(/ /g, '-')}`;
}

function numberOf(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

interface FootballRow {
  d?: unknown;
  h?: unknown;
  a?: unknown;
  hg?: unknown;
  ag?: unknown;
  hthg?: unknown;
  htag?: unknown;
  hxg?: unknown;
  axg?: unknown;
  hs?: unknown;
  as?: unknown;
  hst?: unknown;
  ast?: unknown;
  hc?: unknown;
  ac?: unknown;
  hf?: unknown;
  af?: unknown;
  hy?: unknown;
  ay?: unknown;
  hr?: unknown;
  ar?: unknown;
  ref?: unknown;
}

/** The matches in a published football-data.co.uk season JSON. */
export function parseFootballData(body: unknown): FootballMatch[] {
  const rows = (body as { matches?: unknown } | null)?.matches;
  if (!Array.isArray(rows)) return [];
  const out: FootballMatch[] = [];
  const numberFields: [keyof FootballMatch, keyof FootballRow][] = [
    ['homeGoals', 'hg'],
    ['awayGoals', 'ag'],
    ['halfTimeHome', 'hthg'],
    ['halfTimeAway', 'htag'],
    ['homeXg', 'hxg'],
    ['awayXg', 'axg'],
    ['homeShots', 'hs'],
    ['awayShots', 'as'],
    ['homeOnTarget', 'hst'],
    ['awayOnTarget', 'ast'],
    ['homeCorners', 'hc'],
    ['awayCorners', 'ac'],
    ['homeFouls', 'hf'],
    ['awayFouls', 'af'],
    ['homeYellow', 'hy'],
    ['awayYellow', 'ay'],
    ['homeRed', 'hr'],
    ['awayRed', 'ar'],
  ];
  for (const raw of rows as FootballRow[]) {
    const date = typeof raw.d === 'string' ? raw.d : '';
    const home = typeof raw.h === 'string' ? raw.h : '';
    const away = typeof raw.a === 'string' ? raw.a : '';
    if (!date || !home || !away) continue;
    const match: FootballMatch = {
      date,
      homeKey: footballKey(home),
      awayKey: footballKey(away),
    };
    for (const [field, column] of numberFields) {
      const value = numberOf(raw[column]);
      if (value !== undefined) Object.assign(match, { [field]: value });
    }
    if (typeof raw.ref === 'string' && raw.ref.trim()) {
      match.referee = raw.ref.trim();
    }
    out.push(match);
  }
  return out;
}

/** All matches of a published football-data.co.uk season. */
export async function fetchFootballSeason(
  code: string
): Promise<FootballMatch[]> {
  const body = await cachedJson(
    `football:${code}`,
    `${FOOTBALL_DATA_RAW}/${code}.json`,
    6 * 60 * 60_000,
    (value) => value
  );
  return parseFootballData(body);
}

export interface StandingRow {
  slug: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** The last five results, oldest first. */
  form: ('W' | 'D' | 'L')[];
}

/** The league table worked out from the season's finished matches. */
export function computeStandings(matches: FootballMatch[]): StandingRow[] {
  const table = new Map<string, StandingRow>();
  const entry = (key: string): StandingRow | null => {
    if (key.startsWith('other:') || !TEAMS[key]) return null;
    let row = table.get(key);
    if (!row) {
      row = {
        slug: key,
        name: TEAMS[key].name,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0,
        form: [],
      };
      table.set(key, row);
    }
    return row;
  };
  const ordered = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  for (const match of ordered) {
    if (match.homeGoals === undefined || match.awayGoals === undefined)
      continue;
    const home = entry(match.homeKey);
    const away = entry(match.awayKey);
    if (!home || !away) continue;
    home.played++;
    away.played++;
    home.goalsFor += match.homeGoals;
    home.goalsAgainst += match.awayGoals;
    away.goalsFor += match.awayGoals;
    away.goalsAgainst += match.homeGoals;
    if (match.homeGoals > match.awayGoals) {
      home.won++;
      home.points += 3;
      home.form.push('W');
      away.lost++;
      away.form.push('L');
    } else if (match.homeGoals < match.awayGoals) {
      away.won++;
      away.points += 3;
      away.form.push('W');
      home.lost++;
      home.form.push('L');
    } else {
      home.drawn++;
      away.drawn++;
      home.points++;
      away.points++;
      home.form.push('D');
      away.form.push('D');
    }
    home.goalDifference = home.goalsFor - home.goalsAgainst;
    away.goalDifference = away.goalsFor - away.goalsAgainst;
  }
  return [...table.values()]
    .map((row) => ({ ...row, form: row.form.slice(-5) }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDifference - a.goalDifference ||
        b.goalsFor - a.goalsFor ||
        a.name.localeCompare(b.name)
    );
}

export interface ResultStandingRow {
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
  /** The last five results, oldest first. */
  form: ('W' | 'D' | 'L')[];
}

/** A league table worked out from finished TheSportsDB events. */
export function computeResultStandings(
  results: ResultEvent[]
): ResultStandingRow[] {
  const table = new Map<string, ResultStandingRow>();
  const entry = (team: ResultTeam): ResultStandingRow => {
    let row = table.get(team.key);
    if (!row) {
      row = {
        key: team.key,
        slug: team.slug,
        name: team.name,
        ...(team.badge ? { badge: team.badge } : {}),
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0,
        form: [],
      };
      table.set(team.key, row);
    }
    return row;
  };
  const ordered = [...results].sort((a, b) => a.kickoff - b.kickoff);
  for (const result of ordered) {
    const home = entry(result.home);
    const away = entry(result.away);
    home.played++;
    away.played++;
    home.goalsFor += result.homeScore;
    home.goalsAgainst += result.awayScore;
    away.goalsFor += result.awayScore;
    away.goalsAgainst += result.homeScore;
    if (result.homeScore > result.awayScore) {
      home.won++;
      home.points += 3;
      home.form.push('W');
      away.lost++;
      away.form.push('L');
    } else if (result.homeScore < result.awayScore) {
      away.won++;
      away.points += 3;
      away.form.push('W');
      home.lost++;
      home.form.push('L');
    } else {
      home.drawn++;
      away.drawn++;
      home.points++;
      away.points++;
      home.form.push('D');
      away.form.push('D');
    }
    home.goalDifference = home.goalsFor - home.goalsAgainst;
    away.goalDifference = away.goalsFor - away.goalsAgainst;
  }
  return [...table.values()]
    .map((row) => ({ ...row, form: row.form.slice(-5) }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDifference - a.goalDifference ||
        b.goalsFor - a.goalsFor ||
        a.name.localeCompare(b.name)
    );
}

/** The 36-team Champions League league phase table from TheSportsDB results. */
export async function fetchUclStandings(): Promise<ResultStandingRow[]> {
  const league = RESULT_LEAGUES[1];
  const latest = await fetchLatestRound(league).catch(() => null);
  const year = new Date().getFullYear();
  const start = new Date().getMonth() >= 6 ? year : year - 1;
  const season = latest?.season ?? `${start}-${start + 1}`;
  const results: ResultEvent[] = [];
  // TheSportsDB numbers league-phase matchdays 1–8, but rounds 1–3 also carry
  // the July/August qualifiers, so those months are left out.
  const lastRound = Math.min(Math.max(latest?.round ?? 8, 1), 8);
  for (let round = 1; round <= lastRound; round++) {
    const events = await fetchRoundResults(league, round, season);
    for (const event of events) {
      const month = new Date(event.kickoff).getUTCMonth();
      if (month === 6 || month === 7) continue;
      results.push(event);
    }
  }
  return computeResultStandings(results);
}

/** The football-data.co.uk stats for a finished match, when they are out yet. */
export async function fetchFootballMatch(
  result: ResultEvent
): Promise<FootballMatch | null> {
  const code = seasonCode(result.kickoff);
  const matches = await fetchFootballSeason(code);
  const day = new Date(result.kickoff).toISOString().slice(0, 10);
  return (
    matches.find(
      (match) =>
        match.date === day &&
        match.homeKey === result.home.key &&
        match.awayKey === result.away.key
    ) ?? null
  );
}
