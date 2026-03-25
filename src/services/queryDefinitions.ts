export type BeatCategory = 'global-signal' | 'europe-france' | 'thematic' | 'wire';

export interface QueryDefinition {
  id: string;
  /** Short display name for the Beat Manager UI */
  label: string;
  /** One-sentence description of what this beat surfaces */
  description: string;
  /** Grouping for the Beat Manager UI */
  beatCategory: BeatCategory;
  scale: 'local' | 'regional' | 'national' | 'international';
  countries?: string[];
  languages?: string[];
  query?: string;
  category?: string;
  prioritydomain?: 'top' | 'medium';
  size?: number;
}

/**
 * Editorial Beats — replaces both ANCHOR_QUERIES and ROTATION_POOL.
 *
 * Philosophy: significance-first, not geography-first.
 * Each beat targets a story *type* that produces genuinely newsworthy content
 * from wherever it is happening, rather than all content from a location.
 *
 * 16 beats total (down from 30) × size 15 = up to 240 articles/refresh.
 * Budget: 16 API calls per refresh cycle.
 *
 * Groups:
 *   global-signal (8) — high-significance story types, worldwide scope
 *   europe-france (4) — European institutions + French national coverage
 *   thematic      (2) — depth beats (science, social movements)
 *   wire          (2) — catch-all top-tier wire coverage
 */
export const EDITORIAL_BEATS: QueryDefinition[] = [

  // ── Global Signal (8) ────────────────────────────────────────────────────

  {
    id: 'beat-armed-conflict',
    label: 'Armed conflicts & crises',
    description: 'Active wars, ceasefires, peace talks, humanitarian corridors',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'conflict OR ceasefire OR offensive OR "peace talks" OR "humanitarian corridor" OR siege OR "armed forces"',
    category: 'world',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-geopolitics',
    label: 'Geopolitics & diplomacy',
    description: 'Summits, treaties, sanctions, multilateral institutions',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'summit OR NATO OR "UN Security Council" OR "foreign minister" OR treaty OR sanctions OR "bilateral talks" OR embargo',
    category: 'world,politics',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-political-power',
    label: 'Political transitions & elections',
    description: 'Elections, government formations, coups, impeachments',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'election OR "prime minister" OR president OR parliament OR coup OR impeachment OR "government formation" OR "snap election"',
    category: 'politics',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-economy-markets',
    label: 'Economic shocks & markets',
    description: 'Recessions, market crashes, trade wars, debt crises, major corporate events',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'recession OR inflation OR "interest rate" OR "stock market" OR "trade war" OR bankruptcy OR "debt crisis" OR tariff OR "central bank"',
    category: 'business',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-climate-disasters',
    label: 'Climate events & disasters',
    description: 'Earthquakes, hurricanes, wildfires, floods, climate negotiations',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'earthquake OR hurricane OR wildfire OR flooding OR drought OR "climate summit" OR "natural disaster" OR tsunami',
    category: 'environment',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-tech-ai',
    label: 'Technology, AI & cybersecurity',
    description: 'AI breakthroughs, data breaches, regulatory actions, surveillance',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: '"artificial intelligence" OR cybersecurity OR "data breach" OR "AI regulation" OR surveillance OR "tech giant" OR quantum',
    category: 'technology,science',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-accountability',
    label: 'Justice, accountability & rights',
    description: 'War crimes trials, corruption scandals, indictments, international courts',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'trial OR conviction OR "war crimes" OR corruption OR indictment OR "international court" OR tribunal OR "human rights violation"',
    category: 'world,politics',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-health-crisis',
    label: 'Health crises & epidemics',
    description: 'Outbreaks, WHO alerts, public health emergencies',
    beatCategory: 'global-signal',
    scale: 'international',
    languages: ['en'],
    query: 'pandemic OR outbreak OR epidemic OR "public health emergency" OR WHO OR "health crisis" OR "disease spread"',
    category: 'health',
    prioritydomain: 'top',
    size: 15,
  },

  // ── Europe & France (4) ───────────────────────────────────────────────────

  {
    id: 'beat-eu-institutions',
    label: 'EU institutions & policy',
    description: 'European Commission, Parliament, ECJ rulings, Eurozone policy',
    beatCategory: 'europe-france',
    scale: 'international',
    languages: ['en', 'fr'],
    query: '"European Commission" OR "European Parliament" OR "EU summit" OR Eurozone OR "European Court" OR "Brussels" OR "von der Leyen"',
    category: 'politics,world',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-france-national',
    label: 'France national affairs',
    description: 'French government, Assemblée nationale, political developments in French',
    beatCategory: 'europe-france',
    scale: 'national',
    countries: ['fr'],
    languages: ['fr'],
    query: 'Macron OR "premier ministre" OR "gouvernement" OR "Assemblée nationale" OR "Sénat" OR "Élysée" OR "ministre"',
    category: 'top,politics',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-france-society',
    label: 'France — society & social movements',
    description: 'French strikes, protests, cost-of-living, social reforms',
    beatCategory: 'europe-france',
    scale: 'national',
    countries: ['fr'],
    languages: ['fr'],
    query: 'grève OR manifestation OR syndicat OR chômage OR réforme OR "pouvoir d\'achat" OR "crise sociale" OR agriculture',
    category: 'top',
    size: 15,
  },

  {
    id: 'beat-francophone-world',
    label: 'Francophone world',
    description: 'Top stories from French-speaking countries: Belgium, Switzerland, Canada, Maghreb, West Africa',
    beatCategory: 'europe-france',
    scale: 'international',
    countries: ['be', 'ch', 'ca', 'ma', 'dz', 'tn', 'sn', 'ci', 'cd'],
    languages: ['fr'],
    category: 'top',
    prioritydomain: 'top',
    size: 15,
  },

  // ── Thematic depth (2) ────────────────────────────────────────────────────

  {
    id: 'beat-science-innovation',
    label: 'Science & innovation',
    description: 'Discoveries, Nobel prizes, space missions, climate research',
    beatCategory: 'thematic',
    scale: 'international',
    languages: ['en'],
    query: 'discovery OR breakthrough OR "Nobel Prize" OR "space mission" OR "scientific study" OR "climate research" OR "gene therapy"',
    category: 'science',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-social-movements',
    label: 'Social movements & civil society',
    description: 'Global protests, civil rights campaigns, activism',
    beatCategory: 'thematic',
    scale: 'international',
    languages: ['en'],
    query: 'protest OR "civil rights" OR "human rights" OR "social movement" OR demonstration OR activist OR "mass rally"',
    category: 'world',
    prioritydomain: 'top',
    size: 15,
  },

  // ── Wire catch-all (2) ────────────────────────────────────────────────────

  {
    id: 'beat-global-wire',
    label: 'Global wire — top stories',
    description: 'Most-published stories from top-tier international wire services',
    beatCategory: 'wire',
    scale: 'international',
    languages: ['en'],
    category: 'top',
    prioritydomain: 'top',
    size: 15,
  },

  {
    id: 'beat-france-intl-press',
    label: 'France in international press',
    description: 'How foreign English-language press is covering France',
    beatCategory: 'wire',
    scale: 'national',
    languages: ['en'],
    query: 'France OR "French government" OR Macron OR "French politics" OR "Paris"',
    category: 'top',
    prioritydomain: 'top',
    size: 15,
  },
];
