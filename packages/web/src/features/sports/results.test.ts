import { describe, expect, it } from 'vitest';
import {
  applyFinishedToStandings,
  buildLiveStandings,
  computeResultStandings,
  computeStandings,
  parseFootballData,
  parseLiveScores,
  parseResultEvent,
  parseStatRows,
  seasonCode,
  type LiveMatch,
  type ResultEvent,
} from './results';

describe('parseResultEvent', () => {
  it('reads a finished Premier League result', () => {
    const parsed = parseResultEvent({
      idEvent: '2400001',
      strLeague: 'English Premier League',
      intRound: '18',
      strSeason: '2026-2027',
      strTimestamp: '2026-12-30T19:30:00',
      strHomeTeam: 'Ipswich Town',
      strAwayTeam: 'Chelsea',
      intHomeScore: '0',
      intAwayScore: '4',
      strVenue: 'Portman Road',
      strVideo: 'https://www.youtube.com/watch?v=8vxCm-74A6o',
      strStatus: 'FT',
      strHomeTeamBadge: 'https://r2.thesportsdb.com/images/media/team/badge/ipswich.png',
    });
    expect(parsed).toMatchObject({
      id: '2400001',
      leagueName: 'English Premier League',
      round: 18,
      kickoff: Date.parse('2026-12-30T19:30:00Z'),
      home: { key: 'ipswich', name: 'Ipswich Town', slug: 'ipswich' },
      away: { key: 'chelsea', name: 'Chelsea', slug: 'chelsea' },
      homeScore: 0,
      awayScore: 4,
      venue: 'Portman Road',
      videoUrl: 'https://www.youtube.com/watch?v=8vxCm-74A6o',
      status: 'FT',
    });
  });

  it('keeps a badge for a club without a bundled crest', () => {
    const parsed = parseResultEvent({
      idEvent: '2500001',
      strLeague: 'UEFA Champions League',
      intRound: '6',
      strTimestamp: '2026-12-09T20:00:00',
      strHomeTeam: 'LASK',
      strAwayTeam: 'Fenerbahçe',
      intHomeScore: '2',
      intAwayScore: '2',
      strHomeTeamBadge: 'https://r2.thesportsdb.com/images/media/team/badge/lask.png',
    });
    expect(parsed).toMatchObject({
      round: 6,
      home: {
        key: 'other:lask',
        name: 'LASK',
        slug: null,
        badge: 'https://r2.thesportsdb.com/images/media/team/badge/lask.png',
      },
      away: { key: 'fener', name: 'Fenerbahçe', slug: 'fener' },
      homeScore: 2,
      awayScore: 2,
    });
  });

  it('ignores an event without a final score', () => {
    expect(
      parseResultEvent({
        idEvent: '2400002',
        strTimestamp: '2027-01-01T19:30:00',
        strHomeTeam: 'Leeds United',
        strAwayTeam: 'Everton',
        intHomeScore: null,
        intAwayScore: null,
      })
    ).toBeNull();
    expect(parseResultEvent({})).toBeNull();
  });
});

describe('parseStatRows', () => {
  it('reads numeric stat rows', () => {
    const rows = parseStatRows({
      eventstats: [
        { strStat: 'Passes accurate', intHome: '287', intAway: '490' },
        { strStat: 'Blocked Shots', intHome: '4', intAway: '7' },
        { strStat: 'Bad row', intHome: null, intAway: '' },
      ],
    });
    expect(rows).toEqual([
      { label: 'Passes accurate', home: 287, away: 490 },
      { label: 'Blocked Shots', home: 4, away: 7 },
    ]);
    expect(parseStatRows(null)).toEqual([]);
    expect(parseStatRows({})).toEqual([]);
  });
});

describe('seasonCode', () => {
  it('names the season a date falls in', () => {
    expect(seasonCode(Date.parse('2026-12-30T19:30:00Z'))).toBe('2627');
    expect(seasonCode(Date.parse('2027-01-01T19:30:00Z'))).toBe('2627');
    expect(seasonCode(Date.parse('2027-05-24T19:30:00Z'))).toBe('2627');
    expect(seasonCode(Date.parse('2027-08-14T11:30:00Z'))).toBe('2728');
  });
});

describe('parseFootballData', () => {
  it('reads football-data.co.uk match stats and maps team names to slugs', () => {
    const matches = parseFootballData({
      matches: [
        {
          d: '2026-12-30',
          h: 'Ipswich',
          a: 'Chelsea',
          hg: 0,
          ag: 4,
          hthg: 0,
          htag: 1,
          hxg: 0.15,
          axg: 1.51,
          hs: 4,
          as: 18,
          hst: 1,
          ast: 7,
          hc: 3,
          ac: 9,
          hf: 10,
          af: 9,
          hy: 2,
          ay: 1,
          hr: 0,
          ar: 0,
          ref: 'D England',
        },
      ],
    });
    expect(matches).toEqual([
      {
        date: '2026-12-30',
        homeKey: 'ipswich',
        awayKey: 'chelsea',
        homeGoals: 0,
        awayGoals: 4,
        halfTimeHome: 0,
        halfTimeAway: 1,
        homeXg: 0.15,
        awayXg: 1.51,
        homeShots: 4,
        awayShots: 18,
        homeOnTarget: 1,
        awayOnTarget: 7,
        homeCorners: 3,
        awayCorners: 9,
        homeFouls: 10,
        awayFouls: 9,
        homeYellow: 2,
        awayYellow: 1,
        homeRed: 0,
        awayRed: 0,
        referee: 'D England',
      },
    ]);
  });

  it('maps Manchester and Forest shorthand, and keeps unknown clubs', () => {
    const matches = parseFootballData({
      matches: [
        { d: '2026-12-30', h: 'Man United', a: "Nott'm Forest" },
        { d: '2026-12-30', h: 'Man City', a: 'Some Town' },
        { d: 'bad' },
      ],
    });
    expect(matches.map((m) => [m.homeKey, m.awayKey])).toEqual([
      ['manutd', 'forest'],
      ['mancity', 'other:some-town'],
    ]);
  });
});

describe('computeStandings', () => {
  const match = (
    date: string,
    homeKey: string,
    awayKey: string,
    homeGoals: number,
    awayGoals: number
  ) => ({ date, homeKey, awayKey, homeGoals, awayGoals });

  it('scores, sorts and keeps a five-match form line', () => {
    const rows = computeStandings([
      match('2026-08-15', 'arsenal', 'chelsea', 2, 1),
      match('2026-08-22', 'arsenal', 'liverpool', 0, 0),
      match('2026-08-29', 'chelsea', 'liverpool', 3, 1),
    ]);
    expect(rows.map((r) => [r.name, r.played, r.points, r.goalDifference])).toEqual([
      ['Arsenal', 2, 4, 1],
      ['Chelsea', 2, 3, 1],
      ['Liverpool', 2, 1, -2],
    ]);
    expect(rows[0].form).toEqual(['W', 'D']);
    expect(rows[1].form).toEqual(['L', 'W']);
    expect(rows[2].form).toEqual(['D', 'L']);
    expect(rows[0]).toMatchObject({ won: 1, drawn: 1, lost: 0, goalsFor: 2, goalsAgainst: 1 });
  });

  it('skips matches without goals or with unknown clubs', () => {
    const rows = computeStandings([
      match('2026-08-15', 'arsenal', 'chelsea', 1, 0),
      { date: '2026-08-16', homeKey: 'arsenal', awayKey: 'other:some-town', homeGoals: 5, awayGoals: 0 },
      { date: '2026-08-17', homeKey: 'chelsea', awayKey: 'arsenal' },
    ]);
    expect(rows.map((r) => [r.slug, r.played, r.points])).toEqual([
      ['arsenal', 1, 3],
      ['chelsea', 1, 0],
    ]);
  });
});

describe('computeResultStandings', () => {
  const team = (key: string, slug: string | null, name: string) => ({
    key,
    slug,
    name,
    ...(slug ? {} : { badge: `https://badge/${key}` }),
  });
  const event = (
    kickoff: number,
    home: ReturnType<typeof team>,
    away: ReturnType<typeof team>,
    homeScore: number,
    awayScore: number
  ): ResultEvent => ({
    id: String(kickoff),
    round: 1,
    kickoff,
    home,
    away,
    homeScore,
    awayScore,
  });

  it('builds an ordered table and keeps badges for unknown clubs', () => {
    const madrid = team('realmadrid', 'realmadrid', 'Real Madrid');
    const arsenal = team('arsenal', 'arsenal', 'Arsenal');
    const lazio = team('lazio', 'lazio', 'Lazio');
    const rows = computeResultStandings([
      event(Date.parse('2026-09-16T19:00:00Z'), madrid, arsenal, 2, 1),
      event(Date.parse('2026-09-30T19:00:00Z'), arsenal, lazio, 3, 0),
      event(Date.parse('2026-10-21T19:00:00Z'), madrid, lazio, 1, 1),
    ]);
    expect(rows.map((r) => [r.name, r.played, r.points, r.goalDifference])).toEqual([
      ['Real Madrid', 2, 4, 1],
      ['Arsenal', 2, 3, 2],
      ['Lazio', 2, 1, -3],
    ]);
    expect(rows[0].form).toEqual(['W', 'D']);
    expect(rows[1].form).toEqual(['L', 'W']);
    expect(rows[2].form).toEqual(['L', 'D']);
  });
});

describe('parseLiveScores', () => {
  it('reads live matches and maps known clubs to slugs', () => {
    const matches = parseLiveScores({
      livescore: [
        {
          idEvent: '2573447',
          idLeague: '4328',
          strHomeTeam: 'Arsenal',
          strAwayTeam: 'Chelsea',
          intHomeScore: '1',
          intAwayScore: '0',
          strProgress: '16',
          strStatus: '1H',
        },
        {
          idEvent: '2573448',
          idLeague: '4480',
          strHomeTeam: 'LASK',
          strAwayTeam: 'Fenerbahçe',
          intHomeScore: 2,
          intAwayScore: '2',
          strProgress: 'HT',
          strStatus: 'HT',
          strHomeTeamBadge: 'https://badge/lask',
        },
        {
          idEvent: '2573449',
          idLeague: '4328',
          strHomeTeam: 'Brighton and Hove Albion',
          strAwayTeam: 'Manchester United',
          intHomeScore: '4',
          intAwayScore: '2',
          strProgress: '90',
          strStatus: 'FT',
        },
        { idLeague: '4328', strHomeTeam: 'No Score' },
      ],
    });
    expect(matches).toHaveLength(2);
    expect(matches[0]).toMatchObject({
      leagueId: '4328',
      homeKey: 'arsenal',
      awayKey: 'chelsea',
      homeName: 'Arsenal',
      awayName: 'Chelsea',
      homeScore: 1,
      awayScore: 0,
      minute: '16',
      status: '1H',
    });
    expect(matches[1]).toMatchObject({
      leagueId: '4480',
      homeKey: 'other:lask',
      awayKey: 'fener',
      homeBadge: 'https://badge/lask',
      homeScore: 2,
      awayScore: 2,
      minute: 'HT',
    });
  });
});

describe('buildLiveStandings', () => {
  const baseEvent: ResultEvent = {
    id: 'e1',
    round: 1,
    kickoff: 1,
    home: { key: 'arsenal', slug: 'arsenal', name: 'Arsenal' },
    away: { key: 'chelsea', slug: 'chelsea', name: 'Chelsea' },
    homeScore: 1,
    awayScore: 0,
  };
  const liveMatch: LiveMatch = {
    id: 'l1',
    leagueId: '4328',
    homeKey: 'chelsea',
    awayKey: 'liverpool',
    homeName: 'Chelsea',
    awayName: 'Liverpool',
    homeScore: 2,
    awayScore: 0,
    minute: '60',
  };

  it('applies live scores, movement and live chips', () => {
    const base = computeResultStandings([baseEvent]);
    const rows = buildLiveStandings(base, [liveMatch]);
    expect(
      rows.map((r) => [r.name, r.points, r.goalDifference, r.movement])
    ).toEqual([
      ['Chelsea', 3, 1, 1],
      ['Arsenal', 3, 1, -1],
      ['Liverpool', 0, -2, 0],
    ]);
    expect(rows[0].live).toEqual({ score: '2–0', minute: '60' });
    expect(rows[1].live).toBeUndefined();
    expect(rows[2].live).toEqual({ score: '2–0', minute: '60' });
  });

  it('leaves the official table untouched with no live games', () => {
    const base = computeResultStandings([baseEvent]);
    const rows = buildLiveStandings(base, []);
    expect(rows.map((r) => [r.name, r.movement, r.live])).toEqual([
      ['Arsenal', 0, undefined],
      ['Chelsea', 0, undefined],
    ]);
  });
});

describe('applyFinishedToStandings', () => {
  it('adds a just-finished result onto the base table with form', () => {
    const base = computeResultStandings([
      {
        id: 'e1',
        round: 1,
        kickoff: 1,
        home: { key: 'arsenal', slug: 'arsenal', name: 'Arsenal' },
        away: { key: 'chelsea', slug: 'chelsea', name: 'Chelsea' },
        homeScore: 1,
        awayScore: 0,
      },
    ]);
    const extra: ResultEvent = {
      id: 'e2',
      round: 2,
      kickoff: 5,
      home: { key: 'chelsea', slug: 'chelsea', name: 'Chelsea' },
      away: { key: 'liverpool', slug: 'liverpool', name: 'Liverpool' },
      homeScore: 2,
      awayScore: 0,
    };
    const rows = applyFinishedToStandings(base, [extra]);
    expect(
      rows.map((r) => [
        r.name,
        r.played,
        r.points,
        r.goalDifference,
        r.form.join(''),
      ])
    ).toEqual([
      ['Chelsea', 2, 3, 1, 'LW'],
      ['Arsenal', 1, 3, 1, 'W'],
      ['Liverpool', 1, 0, -2, 'L'],
    ]);
    expect(applyFinishedToStandings(base, [])).toBe(base);
  });
});
