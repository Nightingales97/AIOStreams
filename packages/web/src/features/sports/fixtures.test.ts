import { describe, expect, it } from 'vitest';
import type { BaseItemDto } from '../../lib/jellyfin/types';
import {
  buildFixtures,
  channelBase,
  channelRank,
  channelsOf,
  copiesOf,
  parseFixture,
  snapFixturesToOfficial,
} from './fixtures';

const START = '2027-01-01T20:00:00.000Z';

function programme(
  name: string,
  hours: number,
  start = START,
  overview?: string
): BaseItemDto {
  return {
    Name: name,
    StartDate: start,
    EndDate: new Date(Date.parse(start) + hours * 3_600_000).toISOString(),
    ...(overview ? { Overview: overview } : {}),
  };
}

const channel = (
  id: string,
  name: string,
  number: string,
  genres: string[] = []
): BaseItemDto => ({ Id: id, Name: name, ChannelNumber: number, Genres: genres });

describe('parseFixture', () => {
  it('reads a Premier League fixture from a live prefix', () => {
    const parsed = parseFixture(programme('Live FNF: Leeds United v Everton', 2.5));
    expect(parsed).toMatchObject({
      competition: 'pl',
      home: { key: 'leeds', name: 'Leeds United' },
      away: { key: 'everton', name: 'Everton' },
    });
  });

  it('resolves the guide shorthand and the day prefixes', () => {
    expect(
      parseFixture(programme('Live SNF: Bournemouth v A. Villa', 2.25))
    ).toMatchObject({
      competition: 'pl',
      home: { key: 'bournemouth' },
      away: { key: 'villa' },
    });
    expect(
      parseFixture(programme('Live PL: Brighton v Man United', 4))
    ).toMatchObject({ competition: 'pl', home: { key: 'brighton' }, away: { key: 'manutd' } });
    expect(
      parseFixture(programme('Live Premier League: Liverpool v Coventry', 2))
    ).toMatchObject({ competition: 'pl', home: { key: 'liverpool' }, away: { key: 'coventry' } });
  });

  it('reads a Champions League fixture from its live UCL prefix', () => {
    expect(
      parseFixture(programme('Live UCL: Aston Villa v Fenerbahce', 2))
    ).toMatchObject({
      competition: 'ucl',
      home: { key: 'villa', name: 'Aston Villa' },
      away: { key: 'fener', name: 'Fenerbahçe' },
    });
    expect(
      parseFixture(programme('Live: UCL: Paris SG v Barcelona', 2))
    ).toMatchObject({ competition: 'ucl', home: { key: 'psg' }, away: { key: 'barcelona' } });
  });

  it('rejects a UCL programme that does not say it is live (a replay)', () => {
    expect(parseFixture(programme('UCL: Arsenal v Real Madrid', 2))).toBeNull();
  });

  it('rejects women’s football, however the guide names it', () => {
    expect(parseFixture(programme('Live WSL: Chelsea v Arsenal', 2))).toBeNull();
    expect(
      parseFixture(programme('Live: UCL: Arsenal W v Real Madrid W', 2))
    ).toBeNull();
    expect(
      parseFixture(programme('Live: WSW Women v Adelaide U Women', 2))
    ).toBeNull();
    expect(
      parseFixture(
        programme(
          'Live UCL: Arsenal v Real Madrid',
          2,
          START,
          "UEFA Women's Champions League league phase: Arsenal host Real Madrid."
        )
      )
    ).toBeNull();
    expect(
      parseFixture(
        programme(
          'Live UCL: Chelsea v Roma',
          2,
          START,
          "The UEFA Women's Champions League returns to Stamford Bridge."
        )
      )
    ).toBeNull();
  });

  it('keeps a live men’s match whose description does not mention women', () => {
    expect(
      parseFixture(
        programme(
          'Live UCL: Arsenal v Real Madrid',
          2,
          START,
          'The Emirates Stadium sets the stage for this UEFA Champions League league phase encounter.'
        )
      )
    ).toMatchObject({ competition: 'ucl', home: { key: 'arsenal' } });
  });

  it('rejects other competitions, sports and old matches', () => {
    expect(parseFixture(programme('Live EFL: Millwall v Wolves', 2.75))).toBeNull();
    expect(
      parseFixture(programme("Live EFL Cup QF: Liverpool v B'mouth", 2))
    ).toBeNull();
    expect(parseFixture(programme('PL: United v Brighton 17/18', 4))).toBeNull();
    expect(parseFixture(programme('Liverpool v Porto 1996/97', 2))).toBeNull();
    expect(parseFixture(programme('SPFL: Kilmarnock v Rangers', 2))).toBeNull();
    expect(parseFixture(programme('Live: Newcastle RB v Harlequins', 2))).toBeNull();
    expect(
      parseFixture(programme('Live: Newcastle W v Wellington W', 2))
    ).toBeNull();
  });

  it('rejects highlights, shows and anything shorter than a match', () => {
    expect(
      parseFixture(programme('Live UCL: Roma v Real Madrid', 0.5))
    ).toBeNull();
    expect(
      parseFixture(programme('Champions League Final 1997', 0.5))
    ).toBeNull();
    expect(
      parseFixture(programme('PL: Fulham v Arsenal Highlights', 0.5))
    ).toBeNull();
    expect(parseFixture(programme('Premier League 26/27', 2))).toBeNull();
    expect(
      parseFixture(programme('Aston Villa v Liverpool: The Match', 2))
    ).toBeNull();
    expect(parseFixture(programme('Live: Ref Watch', 1))).toBeNull();
    expect(
      parseFixture(programme('Adelaide Strikers v Melbourne Stars', 3.5))
    ).toBeNull();
  });
});

describe('channel copies', () => {
  it('strips quality suffixes and parentheticals', () => {
    expect(channelBase('Sky Sports Main Event UHD')).toBe('Sky Sports Main Event');
    expect(channelBase('Sky Sports Main Event FHD')).toBe('Sky Sports Main Event');
    expect(channelBase('TNT Sports 1 FHD (5.1 + Stereo)')).toBe('TNT Sports 1');
    expect(channelBase('TNT Sports Ultimate 4K UHD')).toBe('TNT Sports Ultimate');
    expect(channelBase('Sky Sports+ FHD')).toBe('Sky Sports+');
  });

  it('ranks 4K/UHD over FHD over HD', () => {
    expect(channelRank('Sky Sports Main Event UHD')).toBe(4);
    expect(channelRank('TNT Sports Ultimate 4K UHD')).toBe(4);
    expect(channelRank('Sky Sports Main Event FHD')).toBe(3);
    expect(channelRank('TNT Sports 1 HD')).toBe(2);
    expect(channelRank('Premier Sports 1')).toBe(1);
  });
});

describe('buildFixtures', () => {
  it('merges the same match across channels and picks the best copy', () => {
    const channels = new Map([
      ['c1', channel('c1', 'Sky Sports Main Event FHD', '275')],
      ['c2', channel('c2', 'Sky Sports Main Event UHD', '274')],
      ['c3', channel('c3', 'Sky Sports Premier League FHD', '276')],
    ]);
    const match = programme('Live FNF: Leeds United v Everton', 2.5);
    const schedules = new Map([
      ['c1', [match]],
      ['c2', [match]],
      ['c3', [match]],
    ]);
    const fixtures = buildFixtures(schedules, channels);
    expect(fixtures).toHaveLength(1);
    const copies = copiesOf(fixtures[0]);
    expect(copies.primary?.Id).toBe('c2');
    expect(copies.label).toBe('Sky Sports Main Event');
    expect(copies.count).toBe(2);
  });

  it('prefers Sky Sports and TNT Sports before other channels, then the best copy', () => {
    const channels = new Map([
      ['p', channel('p', 'Premier Sports 1 FHD', '268', ['Sports'])],
      ['t', channel('t', 'TNT Sports 1 HD', '289', ['TNT Sports'])],
      ['s', channel('s', 'Sky Sports Main Event FHD', '275', ['Sky Sports'])],
    ]);
    const match = programme('Live FNF: Leeds United v Everton', 2.5);
    const all = buildFixtures(
      new Map([
        ['p', [match]],
        ['t', [match]],
        ['s', [match]],
      ]),
      channels
    );
    expect(copiesOf(all[0]).primary?.Id).toBe('s');
    expect(copiesOf(all[0]).count).toBe(3);
    expect(channelsOf(all[0]).map((c) => c.channel.Id)).toEqual(['s', 't', 'p']);

    const tntAndPremier = buildFixtures(
      new Map([
        ['p', [match]],
        ['t', [match]],
      ]),
      channels
    );
    expect(copiesOf(tntAndPremier[0]).primary?.Id).toBe('t');
  });

  it('keeps matches apart by kick-off time and sorts by start', () => {
    const channels = new Map([
      ['c1', channel('c1', 'Sky Sports Premier League FHD', '276')],
    ]);
    const schedules = new Map([
      [
        'c1',
        [
          programme('Live PL: Brighton v Man United', 4, '2027-01-02T11:00:00.000Z'),
          programme('Live FNF: Leeds United v Everton', 2.5, START),
          programme('Live UCL: Aston Villa v Fenerbahce', 2, '2027-01-03T20:00:00.000Z'),
        ],
      ],
    ]);
    const fixtures = buildFixtures(schedules, channels);
    expect(fixtures.map((f) => f.competition)).toEqual(['pl', 'pl', 'ucl']);
    expect(fixtures.map((f) => f.start)).toEqual([
      Date.parse(START),
      Date.parse('2027-01-02T11:00:00.000Z'),
      Date.parse('2027-01-03T20:00:00.000Z'),
    ]);
  });
});

describe('event channel titles', () => {
  it('reads competition-first titles with no Live word', () => {
    expect(
      parseFixture(programme('English Premier League Liverpool vs Coventry City', 4))
    ).toMatchObject({
      competition: 'pl',
      home: { key: 'liverpool', name: 'Liverpool' },
      away: { key: 'coventry', name: 'Coventry City' },
    });
    expect(
      parseFixture(
        programme('English Premier League (4K) Brighton & Hove Albion vs Manchester United', 4)
      )
    ).toMatchObject({
      competition: 'pl',
      home: { key: 'brighton' },
      away: { key: 'manutd' },
    });
    expect(
      parseFixture(programme('UEFA Champions League Real Madrid vs Arsenal', 4))
    ).toMatchObject({
      competition: 'ucl',
      home: { key: 'realmadrid' },
      away: { key: 'arsenal' },
    });
  });

  it('still rejects a colon-titled replay and women’s games', () => {
    expect(parseFixture(programme('UCL: Arsenal v Real Madrid', 2))).toBeNull();
    expect(
      parseFixture(programme('English Premier League Women Chelsea vs Arsenal', 4))
    ).toBeNull();
  });
});

describe('snapFixturesToOfficial', () => {
  it('moves event-channel fixtures to the real kickoff and merges copies', () => {
    const channels = new Map([
      ['m1', channel('m1', 'MonoMAX 07', '500', ['MonoMAX'])],
      ['p1', channel('p1', 'Premier Sports 1 FHD', '268', ['Sports'])],
    ]);
    const schedules = new Map([
      [
        'm1',
        [
          programme(
            'English Premier League Arsenal vs Ipswich Town',
            4,
            '2027-01-02T18:20:00.000Z'
          ),
        ],
      ],
      [
        'p1',
        [
          programme(
            'Live Premier League: Arsenal v Ipswich',
            2.083,
            '2027-01-02T15:00:00.000Z'
          ),
        ],
      ],
    ]);
    const raw = buildFixtures(schedules, channels);
    expect(raw).toHaveLength(2);
    const kickoff = Date.parse('2027-01-02T15:00:00.000Z');
    const snapped = snapFixturesToOfficial(raw, [
      { competition: 'pl', homeKey: 'arsenal', awayKey: 'ipswich', kickoff },
    ]);
    expect(snapped).toHaveLength(1);
    expect(snapped[0].start).toBe(kickoff);
    expect(snapped[0].end).toBe(kickoff + 115 * 60_000);
    expect(copiesOf(snapped[0]).label).toBe('Premier Sports 1');
    expect(snapped[0].channels.map((c) => c.channel.Name)).toEqual([
      'Premier Sports 1 FHD',
      'MonoMAX 07',
    ]);
  });

  it('leaves fixtures alone with no official schedule', () => {
    const channels = new Map([
      ['m1', channel('m1', 'MonoMAX 07', '500', ['MonoMAX'])],
    ]);
    const schedules = new Map([
      [
        'm1',
        [
          programme(
            'English Premier League Arsenal vs Ipswich Town',
            4,
            '2027-01-02T18:20:00.000Z'
          ),
        ],
      ],
    ]);
    const raw = buildFixtures(schedules, channels);
    expect(snapFixturesToOfficial(raw, [])).toBe(raw);
  });
});
