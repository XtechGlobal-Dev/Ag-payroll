/**
 * The modern awards of the "Update pay rates" page's first step ("Find your award"): the 121 industry and
 * occupation awards in force, MA000001 to MA000122 without MA000037, each with its code. A list to look an
 * award up and open its pay guide: Payroll does not read rates from it (its own rates are in `award.ts`).
 *
 * Read on 2026-12-10 from the title of each award's own page on the Fair Work Ombudsman's site
 * (https://awards.fairwork.gov.au/MA000004.html says "General Retail Industry Award 2020 [MA000004]"), and each
 * award's pay guide was opened the same day: all 121 answer with a PDF. MA000037, the Quarrying Award 2010, is
 * left out: it was revoked when the Cement, Lime and Quarrying Award 2020 (MA000055) took its place, its page
 * now shows that award and it has no pay guide. The codes after MA000122 are enterprise and State reference
 * public sector awards (Telstra, Australia Post, the Victorian public service…), which a firm's clients are not
 * paid under; they are left out too.
 * Awards change name when they are remade ("… Award 2010" became "… Award 2020"), so read the list again when
 * one looks out of date. Pure, so the browser can search it.
 */

export interface ModernAward {
  /** The award's code, "MA000004". */
  code: string;
  /** Its name as Fair Work writes it, "General Retail Industry Award 2020". */
  name: string;
}

/** Code and name, A to Z by name. */
const AWARDS: readonly (readonly [string, string])[] = [
  ["MA000115", "Aboriginal and Torres Strait Islander Health Workers and Practitioners and Aboriginal Community Controlled Health Services Award 2020"],
  ["MA000018", "Aged Care Award 2010"],
  ["MA000046", "Air Pilots Award 2020"],
  ["MA000047", "Aircraft Cabin Crew Award 2020"],
  ["MA000048", "Airline Operations - Ground Staff Award 2020"],
  ["MA000049", "Airport Employees Award 2020"],
  ["MA000092", "Alpine Resorts Award 2020"],
  ["MA000060", "Aluminium Industry Award 2020"],
  ["MA000098", "Ambulance and Patient Transport Industry Award 2020"],
  ["MA000080", "Amusement, Events and Recreation Award 2020"],
  ["MA000118", "Animal Care and Veterinary Services Award 2020"],
  ["MA000114", "Aquaculture Industry Award 2020"],
  ["MA000079", "Architects Award 2020"],
  ["MA000054", "Asphalt Industry Award 2020"],
  ["MA000019", "Banking, Finance and Insurance Award 2020"],
  ["MA000001", "Black Coal Mining Industry Award 2020"],
  ["MA000078", "Book Industry Award 2020"],
  ["MA000091", "Broadcasting, Recorded Entertainment and Cinemas Award 2020"],
  ["MA000020", "Building and Construction General On-site Award 2020"],
  ["MA000021", "Business Equipment Award 2020"],
  ["MA000095", "Car Parking Award 2020"],
  ["MA000055", "Cement, Lime and Quarrying Award 2020"],
  ["MA000070", "Cemetery Industry Award 2020"],
  ["MA000120", "Children's Services Award 2010"],
  ["MA000022", "Cleaning Services Award 2020"],
  ["MA000002", "Clerks—Private Sector Award 2020"],
  ["MA000045", "Coal Export Terminals Award 2020"],
  ["MA000083", "Commercial Sales Award 2020"],
  ["MA000056", "Concrete Products Award 2020"],
  ["MA000023", "Contract Call Centres Award 2020"],
  ["MA000110", "Corrections and Detention (Private Sector) Award 2020"],
  ["MA000024", "Cotton Ginning Award 2020"],
  ["MA000085", "Dredging Industry Award 2020"],
  ["MA000096", "Dry Cleaning and Laundry Industry Award 2020"],
  ["MA000075", "Educational Services (Post-Secondary Education) Award 2020"],
  ["MA000076", "Educational Services (Schools) General Staff Award 2020"],
  ["MA000077", "Educational Services (Teachers) Award 2020"],
  ["MA000025", "Electrical, Electronic and Communications Contracting Award 2020"],
  ["MA000088", "Electrical Power Industry Award 2020"],
  ["MA000003", "Fast Food Industry Award 2020"],
  ["MA000111", "Fire Fighting Industry Award 2020"],
  ["MA000094", "Fitness Industry Award 2020"],
  ["MA000073", "Food, Beverage and Tobacco Manufacturing Award 2020"],
  ["MA000105", "Funeral Industry Award 2020"],
  ["MA000101", "Gardening and Landscaping Services Award 2020"],
  ["MA000061", "Gas Industry Award 2020"],
  ["MA000004", "General Retail Industry Award 2020"],
  ["MA000026", "Graphic Arts, Printing and Publishing Award 2020"],
  ["MA000005", "Hair and Beauty Industry Award 2020"],
  ["MA000027", "Health Professionals and Support Services Award 2020"],
  ["MA000006", "Higher Education Industry-Academic Staff-Award 2020"],
  ["MA000007", "Higher Education Industry-General Staff-Award 2020"],
  ["MA000008", "Horse and Greyhound Training Award 2020"],
  ["MA000028", "Horticulture Award 2020"],
  ["MA000009", "Hospitality Industry (General) Award 2020"],
  ["MA000064", "Hydrocarbons Field Geologists Award 2020"],
  ["MA000062", "Hydrocarbons Industry (Upstream) Award 2020"],
  ["MA000029", "Joinery and Building Trades Award 2020"],
  ["MA000067", "Journalists Published Media Award 2020"],
  ["MA000099", "Labour Market Assistance Industry Award 2020"],
  ["MA000116", "Legal Services Award 2020"],
  ["MA000081", "Live Performance Award 2020"],
  ["MA000112", "Local Government Industry Award 2020"],
  ["MA000117", "Mannequins and Models Award 2020"],
  ["MA000010", "Manufacturing and Associated Industries and Occupations Award 2020"],
  ["MA000093", "Marine Tourism and Charter Vessels Award 2020"],
  ["MA000050", "Marine Towage Award 2020"],
  ["MA000086", "Maritime Offshore Oil and Gas Award 2020"],
  ["MA000030", "Market and Social Research Award 2020"],
  ["MA000059", "Meat Industry Award 2020"],
  ["MA000031", "Medical Practitioners Award 2020"],
  ["MA000011", "Mining Industry Award 2020"],
  ["MA000104", "Miscellaneous Award 2020"],
  ["MA000032", "Mobile Crane Hiring Award 2020"],
  ["MA000033", "Nursery Award 2020"],
  ["MA000034", "Nurses Award 2020"],
  ["MA000072", "Oil Refining and Manufacturing Award 2020"],
  ["MA000063", "Passenger Vehicle Transportation Award 2020"],
  ["MA000035", "Pastoral Award 2020"],
  ["MA000097", "Pest Control Industry Award 2020"],
  ["MA000069", "Pharmaceutical Industry Award 2020"],
  ["MA000012", "Pharmacy Industry Award 2020"],
  ["MA000036", "Plumbing and Fire Sprinklers Award 2020"],
  ["MA000051", "Port Authorities Award 2020"],
  ["MA000052", "Ports, Harbours and Enclosed Water Vessels Award 2020"],
  ["MA000074", "Poultry Processing Award 2020"],
  ["MA000057", "Premixed Concrete Award 2020"],
  ["MA000108", "Professional Diving Industry (Industrial) Award 2020"],
  ["MA000109", "Professional Diving Industry (Recreational) Award 2020"],
  ["MA000065", "Professional Employees Award 2020"],
  ["MA000013", "Racing Clubs Events Award 2020"],
  ["MA000014", "Racing Industry Ground Maintenance Award 2020"],
  ["MA000015", "Rail Industry Award 2020"],
  ["MA000106", "Real Estate Industry Award 2020"],
  ["MA000058", "Registered and Licensed Clubs Award 2020"],
  ["MA000119", "Restaurant Industry Award 2020"],
  ["MA000038", "Road Transport and Distribution Award 2020"],
  ["MA000039", "Road Transport (Long Distance Operations) Award 2020"],
  ["MA000107", "Salt Industry Award 2020"],
  ["MA000068", "Seafood Processing Award 2020"],
  ["MA000122", "Seagoing Industry Award 2020"],
  ["MA000016", "Security Services Industry Award 2020"],
  ["MA000040", "Silviculture Award 2020"],
  ["MA000100", "Social, Community, Home Care and Disability Services Industry Award 2010"],
  ["MA000082", "Sporting Organisations Award 2020"],
  ["MA000121", "State Government Agencies Award 2020"],
  ["MA000053", "Stevedoring Industry Award 2020"],
  ["MA000084", "Storage Services and Wholesale Award 2020"],
  ["MA000087", "Sugar Industry Award 2020"],
  ["MA000103", "Supported Employment Services Award 2020"],
  ["MA000066", "Surveying Award 2020"],
  ["MA000041", "Telecommunications Services Award 2020"],
  ["MA000017", "Textile, Clothing, Footwear and Associated Industries Award 2020"],
  ["MA000071", "Timber Industry Award 2020"],
  ["MA000042", "Transport (Cash in Transit) Award 2020"],
  ["MA000102", "Travelling Shows Award 2020"],
  ["MA000089", "Vehicle Repair, Services and Retail Award 2020"],
  ["MA000043", "Waste Management Award 2020"],
  ["MA000113", "Water Industry Award 2020"],
  ["MA000090", "Wine Industry Award 2020"],
  ["MA000044", "Wool Storage, Sampling and Testing Award 2020"],
];

export const MODERN_AWARDS: readonly ModernAward[] = AWARDS.map(([code, name]) => ({ code, name }));

/** Where "Find your award on Fair Work" goes: the Fair Work Ombudsman's award finder. */
export const FIND_MY_AWARD_URL = "https://services.fairwork.gov.au/find-my-award";

/** The award itself, on the Fair Work Ombudsman's site. */
export const awardUrl = (code: string): string => `https://awards.fairwork.gov.au/${code.toUpperCase()}.html`;

/** The award's pay guide (a PDF of its current minimum rates), from the Fair Work Ombudsman's pay calculator. */
export const payGuideUrl = (code: string): string => `https://calculate.fairwork.gov.au/payguides/fairwork/${code.toLowerCase()}/pdf`;

/** Words that say nothing about which award it is, so they are skipped for the initials. */
const FILLER = new Set(["and", "of", "the", "in", "award", "industry"]);

/** Two letters for an award's tile: "General Retail Industry Award 2020" is "GR", "Nurses Award 2020" is "NU". */
export function awardInitials(name: string): string {
  const words = name
    .replace(/['’]/g, "")
    .replace(/[^A-Za-z ]+/g, " ")
    .split(" ")
    .filter((w) => w && !FILLER.has(w.toLowerCase()));
  if (!words.length) return "MA";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

/** Lower case, with dashes and other marks read as spaces, so "clerks private" finds "Clerks—Private Sector". */
const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The awards a search finds, by name or number, in the list's order. Every word typed has to be in the award's
 * name or its code ("retail", "ma000004"). A number alone is the award's number or a number in its name: "4" and
 * "000004" find MA000004, "2010" the awards still dated 2010. A blank search is every award.
 */
export function findAwards(query: string, awards: readonly ModernAward[] = MODERN_AWARDS): ModernAward[] {
  const words = plain(query).split(" ").filter(Boolean);
  if (!words.length) return [...awards];
  return awards.filter((a) => {
    const name = plain(a.name);
    const code = a.code.toLowerCase();
    return words.every((w) => (/^[0-9]+$/.test(w) ? Number(code.slice(2)) === Number(w) || name.split(" ").includes(w) : name.includes(w) || code.includes(w)));
  });
}

/** The first letters the awards' names start with, A to Z, for the list's letter buttons. */
export function awardLetters(awards: readonly ModernAward[] = MODERN_AWARDS): string[] {
  return [...new Set(awards.map((a) => a.name[0].toUpperCase()))].sort();
}

/**
 * Words that don't say which trade a business or an award is about: company words ("Pty", "Ltd"), and the words
 * most awards share ("Industry", "Services", "General").
 */
const VAGUE = new Set(
  (
    "pty ltd limited co company inc incorporated group holding trust trustee enterprise solution trading partner partnership family australia australian " +
    "the and of in for at by on a an new award industry industrie service general associated occupation private sector staff employee professional support " +
    "product operation state government public other"
  ).split(" "),
);

/** The words that carry meaning, lower case, a plain plural's "s" dropped ("Services" and "service" are one word). */
function tradeWords(name: string): string[] {
  return plain(name)
    .split(" ")
    .filter((w) => /^[a-z]+$/.test(w))
    .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => w.length > 2 && !VAGUE.has(w));
}

/**
 * The award a business's name points to, for "Suggested for your business": "Cleaning Services Pty Ltd" is the
 * Cleaning Services Award, "Bondi Fitness" the Fitness Industry Award. A guess from the name alone, so the page
 * says to check it. A whole word of the name has to be a word of the award's name; the award with the most such
 * words wins, then the one whose name is mostly those words. No word in common, or two awards level (a name
 * that only says "Transport"), is no suggestion.
 */
export function suggestAward(businessName: string, awards: readonly ModernAward[] = MODERN_AWARDS): ModernAward | null {
  const words = new Set(tradeWords(businessName));
  if (!words.size) return null;
  let best: ModernAward | null = null;
  let bestScore = 0;
  let level = false;
  for (const a of awards) {
    const own = [...new Set(tradeWords(a.name))];
    const hits = own.filter((w) => words.has(w)).length;
    if (!hits) continue;
    const score = hits + hits / own.length / 2;
    if (score > bestScore + 1e-9) {
      best = a;
      bestScore = score;
      level = false;
    } else if (Math.abs(score - bestScore) < 1e-9) level = true;
  }
  return level ? null : best;
}

/**
 * The last Annual Wage Review, for the "Minimum wages went up" note on the Update pay rates page. The Fair Work
 * Commission's 2026 decision (announced 2 June 2026): modern award minimum wages up 4.75%, and the National
 * Minimum Wage $26.44 an hour, from the first full pay period on or after 1 July 2026. Checked on 2026-12-10
 * against the Fair Work Ombudsman's page (`source`). A note only: no pay figure is worked out from it. Replace
 * it after each year's decision (usually early June, for 1 July).
 */
export const WAGE_REVIEW = {
  from: "2026-07-01",
  fromText: "1 July 2026",
  /** Modern award minimum wages went up by this many per cent. */
  awardsUp: "4.75",
  /** The National Minimum Wage, dollars an hour. */
  minimumHourly: "26.44",
  source: "https://www.fairwork.gov.au/about-us/workplace-laws/annual-wage-review/annual-wage-review-2026",
} as const;
