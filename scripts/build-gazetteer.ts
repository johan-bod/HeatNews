import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

interface GazetteerEntry {
  name: string;
  lat: number;
  lng: number;
  country: string;
  pop: number;
}

interface GazetteerLookup {
  [normalizedName: string]: GazetteerEntry[];
}

/**
 * Remove diacritics for ASCII-folded matching.
 * "München" → "munchen", "São Paulo" → "sao paulo"
 */
function normalize(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Parse a GeoNames TSV file.
 * Format: geonameid \t name \t asciiname \t alternatenames \t latitude \t longitude \t
 *   feature_class \t feature_code \t country_code \t cc2 \t admin1 \t admin2 \t
 *   admin3 \t admin4 \t population \t elevation \t dem \t timezone \t modification_date
 */
function parseGeoNamesTSV(filePath: string, maxAlternates = 5): GazetteerLookup {
  const content = readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());
  const lookup: GazetteerLookup = {};

  for (const line of lines) {
    const fields = line.split('\t');
    if (fields.length < 19) continue;

    const name = fields[1];
    const asciiName = fields[2];
    const alternateNames = fields[3];
    const lat = parseFloat(fields[4]);
    const lng = parseFloat(fields[5]);
    const countryCode = fields[8].toLowerCase();
    const population = parseInt(fields[14], 10) || 0;

    if (!name || isNaN(lat) || isNaN(lng)) continue;

    const entry: GazetteerEntry = {
      name,
      lat: Math.round(lat * 10000) / 10000,
      lng: Math.round(lng * 10000) / 10000,
      country: countryCode,
      pop: population,
    };

    // Index by normalized primary name
    const normalizedName = normalize(name);
    if (!lookup[normalizedName]) lookup[normalizedName] = [];
    lookup[normalizedName].push(entry);

    // Index by ASCII name if different
    const normalizedAscii = normalize(asciiName);
    if (normalizedAscii && normalizedAscii !== normalizedName) {
      if (!lookup[normalizedAscii]) lookup[normalizedAscii] = [];
      lookup[normalizedAscii].push(entry);
    }

    // Index by common alternate names (limit to avoid bloat)
    if (alternateNames) {
      const alts = alternateNames.split(',').slice(0, maxAlternates);
      for (const alt of alts) {
        const normalizedAlt = normalize(alt);
        if (
          normalizedAlt &&
          normalizedAlt.length >= 3 &&
          normalizedAlt !== normalizedName &&
          normalizedAlt !== normalizedAscii
        ) {
          if (!lookup[normalizedAlt]) lookup[normalizedAlt] = [];
          lookup[normalizedAlt].push(entry);
        }
      }
    }
  }

  // Sort entries by population descending for each key
  for (const key of Object.keys(lookup)) {
    lookup[key].sort((a, b) => b.pop - a.pop);
  }

  return lookup;
}

// --- Main ---
//
// Output: a single compact core gazetteer consumed by src/utils/geoInference.
// Wire format per key: [name, lat, lng, country][] (pre-sorted by population,
// population itself is dropped). Selection: worldwide cities pop >= 15000
// plus ALL French cities (product is France-first hyperlocal). Keys that are
// not Latin-script are dropped — the matcher only sees EN/FR/DE/ES/IT text.

const GEONAMES_DIR = join(import.meta.dirname, 'geonames-data');
const PUBLIC_DATA_DIR = join(import.meta.dirname, '..', 'public', 'data');

mkdirSync(PUBLIC_DATA_DIR, { recursive: true });

console.log('Building compact core gazetteer (cities1000, filtered)...');
const lookup = parseGeoNamesTSV(join(GEONAMES_DIR, 'cities1000.txt'), 5);

type CompactEntry = [string, number, number, string];
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const latinKey = /^[a-z0-9][a-z0-9 .'-]*$/;

const compact: Record<string, CompactEntry[]> = {};
let keyCount = 0;
for (const [key, entries] of Object.entries(lookup)) {
  if (!latinKey.test(key)) continue;
  const kept = entries
    .filter(e => e.pop >= 15000 || e.country.toLowerCase() === 'fr')
    .slice(0, 3)
    .map((e): CompactEntry => [e.name, round3(e.lat), round3(e.lng), e.country]);
  if (kept.length > 0) {
    compact[key] = kept;
    keyCount++;
  }
}
console.log(`  ${keyCount} unique name keys`);

writeFileSync(
  join(PUBLIC_DATA_DIR, 'gazetteer-core.json'),
  JSON.stringify(compact),
  'utf-8'
);
console.log('  → public/data/gazetteer-core.json');
console.log('Done!');
