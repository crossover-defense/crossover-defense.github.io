// 개발용 데이터 생성기입니다. 게임 실행/빌드에서는 네트워크를 사용하지 않습니다.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const repository = 'https://github.com/PokeAPI/pokeapi';
const revision = process.argv[2];
if (!revision || !/^[a-f0-9]{40}$/.test(revision)) throw new Error('사용법: node tools/import-pokemon.mjs <PokéAPI 커밋 SHA 40자리>');
const base = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${revision}/data/v2/csv/`;

// CSV의 따옴표/쉼표/개행을 처리합니다. 외부 패키지 없이 공식 CSV만 읽는 작은 파서입니다.
function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      row.push(field.replace(/\r$/, '')); field = '';
      if (char === '\n') { rows.push(row); row = []; }
    } else field += char;
  }
  if (quoted) throw new Error('닫히지 않은 CSV 따옴표');
  if (field || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  const header = rows.shift();
  if (!header) throw new Error('CSV 헤더 누락');
  return rows.filter(values => values.length > 1).map(values => {
    if (values.length !== header.length) throw new Error('CSV 열 개수 불일치');
    return Object.fromEntries(header.map((key, index) => [key, values[index]]));
  });
}
async function fetchCsv(name) {
  const response = await fetch(`${base}${name}.csv`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return [name, parseCsv(await response.text())];
}
const files = ['pokemon_species', 'pokemon_species_names', 'pokemon', 'pokemon_types', 'types', 'type_names', 'languages'];
const tables = Object.fromEntries(await Promise.all(files.map(fetchCsv)));
function requireValue(value, message) { if (value === undefined || value === null || value === '') throw new Error(message); return value; }
const languageId = language => requireValue(tables.languages.find(row => row.identifier === language)?.id, `언어 누락: ${language}`);
const korean = languageId('ko'); const english = languageId('en');
const types = tables.types.filter(row => Number(row.id) <= 18).map(row => ({
  id: row.identifier,
  nameKo: requireValue(tables.type_names.find(name => name.type_id === row.id && name.local_language_id === korean)?.name, '한글 타입명 누락'),
}));
const typeIds = new Map(tables.types.map(row => [row.id, row.identifier]));
const names = new Map(tables.pokemon_species_names.map(row => [`${row.pokemon_species_id}:${row.local_language_id}`, row.name]));

// 승인된 4종의 기존 임시 수치를 프로필로 보관합니다. 원작 종족값/상성을 변환한 것이 아닙니다.
const profiles = {
  'electric-ranged': { role: '원거리', color: '#f5cc55', terrain: 'high', cost: 12, hp: 400, attack: 115, interval: 1.1, range: 3, width: 1, block: 0 },
  'grass-blocker': { role: '지상 · 저지 2', color: '#8ccaa1', terrain: 'ground', cost: 10, hp: 950, attack: 65, interval: 1.3, range: 1, width: 0, block: 2 },
  'fire-ranged': { role: '원거리', color: '#ee9c70', terrain: 'high', cost: 14, hp: 400, attack: 155, interval: 1.5, range: 3, width: 1, block: 0 },
  'water-defender': { role: '지상 · 저지 3', color: '#85c7e7', terrain: 'ground', cost: 12, hp: 1400, attack: 50, interval: 1.4, range: 1, width: 0, block: 3 },
};
function profileFor(primaryType) {
  if (primaryType === 'fire') return 'fire-ranged';
  if (['water', 'rock', 'ground', 'steel'].includes(primaryType)) return 'water-defender';
  if (['electric', 'psychic', 'ghost', 'ice', 'dragon', 'fairy', 'flying'].includes(primaryType)) return 'electric-ranged';
  return 'grass-blocker';
}
const species = tables.pokemon_species.filter(row => row.generation_id === '1').sort((a, b) => Number(a.id) - Number(b.id));
if (species.length !== 151 || species.some((row, index) => Number(row.id) !== index + 1)) throw new Error('1세대 001~151 범위 불일치');
const cards = species.map(row => {
  const form = requireValue(tables.pokemon.find(pokemon => pokemon.species_id === row.id && pokemon.is_default === '1'), '기본 형태 누락');
  const pokemonTypes = tables.pokemon_types.filter(type => type.pokemon_id === form.id).sort((a, b) => Number(a.slot) - Number(b.slot))
    .map(type => requireValue(typeIds.get(type.type_id), '알 수 없는 타입'));
  if (!pokemonTypes.length || pokemonTypes.length > 2 || pokemonTypes.some(type => !types.some(entry => entry.id === type))) throw new Error('타입 데이터 오류');
  return { id: `pokemon-${row.id.padStart(3, '0')}`, kind: 'unit', dexNumber: Number(row.id), generation: 1,
    nameKo: requireValue(names.get(`${row.id}:${korean}`), '한글 이름 누락'),
    nameEn: requireValue(names.get(`${row.id}:${english}`), '영문 이름 누락'),
    unitId: row.identifier, types: pokemonTypes, prototypeProfile: profileFor(pokemonTypes[0]) };
});
const battleUnits = cards.map(card => ({ id: card.unitId, name: card.nameKo, ...profiles[card.prototypeProfile],
  element: requireValue(types.find(type => type.id === card.types[0])?.nameKo, '표시 타입 누락') }));
const catalog = { schemaVersion: 1, source: { repository, revision, directory: 'data/v2/csv',
  typingPolicy: 'current-default-form', speciesPolicy: 'generation-i-001-151' }, types, prototypeProfiles: profiles, cards };
// 모든 다운로드와 검증이 끝난 뒤에만 파일을 씁니다. 같은 원본 SHA로 재생성할 수 있습니다.
const root = new URL('../src/data/', import.meta.url);
await writeFile(new URL('pokemon-cards.json', root), JSON.stringify(catalog, null, 2) + '\n');
await writeFile(new URL('pokemon.json', root), JSON.stringify(battleUnits, null, 2) + '\n');
console.log(`151종 카드/전투 데이터 생성: ${fileURLToPath(root)} (source ${revision})`);
