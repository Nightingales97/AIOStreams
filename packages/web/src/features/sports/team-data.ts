/**
 * The clubs the Sports page knows: the twenty Premier League sides and the
 * European names that turn up in its Champions League listings. Slugs name the
 * crest files under `assets/crests`.
 */

export interface TeamEntry {
  /** What the tile prints; CSS upper-cases it. */
  name: string;
  /** A Premier League club, for recognising a match the guide names without the league. */
  pl: boolean;
  /** Other spellings the guide uses. Matched with `teamKey`. */
  aliases?: string[];
}

export const TEAMS: Record<string, TeamEntry> = {
  arsenal: { name: "Arsenal", pl: true },
  villa: { name: "Aston Villa", pl: true, aliases: ["A Villa"] },
  bournemouth: { name: "Bournemouth", pl: true, aliases: ["B'mouth", "AFC Bournemouth"] },
  brentford: { name: "Brentford", pl: true },
  brighton: { name: "Brighton", pl: true, aliases: ["Brighton & Hove Albion", "Brighton and Hove Albion"] },
  chelsea: { name: "Chelsea", pl: true },
  coventry: { name: "Coventry City", pl: true, aliases: ["Coventry"] },
  palace: { name: "Crystal Palace", pl: true, aliases: ["C Palace"] },
  everton: { name: "Everton", pl: true },
  fulham: { name: "Fulham", pl: true },
  leeds: { name: "Leeds United", pl: true, aliases: ["Leeds"] },
  liverpool: { name: "Liverpool", pl: true },
  mancity: { name: "Manchester City", pl: true, aliases: ["Man City", "Man C"] },
  manutd: { name: "Manchester United", pl: true, aliases: ["Man Utd", "Man United", "Man U"] },
  newcastle: { name: "Newcastle United", pl: true, aliases: ["Newcastle", "Newcastle Utd"] },
  forest: { name: "Nottingham Forest", pl: true, aliases: ["Nott'm Forest", "Nott Forest", "Forest"] },
  sunderland: { name: "Sunderland", pl: true },
  spurs: { name: "Tottenham Hotspur", pl: true, aliases: ["Tottenham", "Spurs"] },
  westham: { name: "West Ham United", pl: false, aliases: ["West Ham"] },
  wolves: { name: "Wolves", pl: false, aliases: ["Wolverhampton", "Wolverhampton Wanderers"] },
  hull: { name: "Hull City", pl: true, aliases: ["Hull"] },
  ipswich: { name: "Ipswich Town", pl: true, aliases: ["Ipswich"] },
  psg: { name: "Paris Saint-Germain", pl: false, aliases: ["PSG", "Paris SG", "Paris"] },
  barcelona: { name: "Barcelona", pl: false, aliases: ["Barca", "FC Barcelona"] },
  realmadrid: { name: "Real Madrid", pl: false, aliases: ["Madrid"] },
  fener: { name: "Fenerbahçe", pl: false, aliases: ["Fenerbahce", "Fener"] },
  roma: { name: "Roma", pl: false, aliases: ["AS Roma"] },
  bayern: { name: "Bayern Munich", pl: false, aliases: ["Bayern", "Bayern München"] },
  inter: { name: "Inter Milan", pl: false, aliases: ["Inter", "Internazionale"] },
  milan: { name: "AC Milan", pl: false, aliases: ["Milan"] },
  juventus: { name: "Juventus", pl: false, aliases: ["Juve"] },
  atletico: { name: "Atlético Madrid", pl: false, aliases: ["Atletico", "Atletico Madrid"] },
  dortmund: { name: "Borussia Dortmund", pl: false, aliases: ["Dortmund"] },
  napoli: { name: "Napoli", pl: false },
  benfica: { name: "Benfica", pl: false, aliases: ["SL Benfica"] },
  porto: { name: "Porto", pl: false, aliases: ["FC Porto"] },
  sporting: { name: "Sporting CP", pl: false, aliases: ["Sporting", "Sporting Lisbon"] },
  ajax: { name: "Ajax", pl: false, aliases: ["AFC Ajax"] },
  psv: { name: "PSV Eindhoven", pl: false, aliases: ["PSV"] },
  feyenoord: { name: "Feyenoord", pl: false },
  celtic: { name: "Celtic", pl: false, aliases: ["Celtic FC"] },
  bruges: { name: "Club Brugge", pl: false, aliases: ["Brugge"] },
  monaco: { name: "Monaco", pl: false, aliases: ["AS Monaco"] },
  marseille: { name: "Marseille", pl: false, aliases: ["Olympique Marseille"] },
  leverkusen: { name: "Bayer Leverkusen", pl: false, aliases: ["Leverkusen"] },
  lazio: { name: "Lazio", pl: false, aliases: ["SS Lazio"] },
  atalanta: { name: "Atalanta", pl: false },
  galatasaray: { name: "Galatasaray", pl: false },
  olympiacos: { name: "Olympiacos", pl: false },
  villarreal: { name: "Villarreal", pl: false },
  athletic: { name: "Athletic Club", pl: false, aliases: ["Athletic Bilbao", "Athletic"] },
  salzburg: { name: "RB Salzburg", pl: false, aliases: ["Salzburg", "Red Bull Salzburg"] },
  shakhtar: { name: "Shakhtar Donetsk", pl: false, aliases: ["Shakhtar"] },
  slavia: { name: "Slavia Prague", pl: false, aliases: ["Slavia"] },
  sparta: { name: "Sparta Prague", pl: false, aliases: ["Sparta"] },
  stuttgart: { name: "VfB Stuttgart", pl: false, aliases: ["Stuttgart"] },
  copenhagen: { name: "Copenhagen", pl: false, aliases: ["FC Copenhagen"] },
};

/** A name reduced to the form the alias table uses: case, accents and punctuation dropped. */
export function teamKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SLUG_BY_NAME: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [slug, team] of Object.entries(TEAMS)) {
    map.set(teamKey(team.name), slug);
    for (const alias of team.aliases ?? []) map.set(teamKey(alias), slug);
  }
  return map;
})();

/** The known club's slug for a name the guide prints, or null when it is one we have not met. */
export function slugForName(raw: string): string | null {
  return SLUG_BY_NAME.get(teamKey(raw)) ?? null;
}
