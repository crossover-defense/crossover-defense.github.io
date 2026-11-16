import rawCatalog from '../data/pokemon-cards.json' with { type: 'json' };

export const pokemonTypeIds = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel',
  'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark', 'fairy'] as const;
export type PokemonType = typeof pokemonTypeIds[number];
const profileIds = ['electric-ranged', 'grass-blocker', 'fire-ranged', 'water-defender'] as const;
export type PrototypeProfile = typeof profileIds[number];

/** 카드 ID는 종/표시 이름과 분리된 안정적인 참조 키입니다. 덱에는 이 ID를 저장합니다. */
export interface PokemonCard {
  readonly id: string;
  readonly kind: 'unit';
  readonly dexNumber: number;
  readonly generation: 1;
  readonly nameKo: string;
  readonly nameEn: string;
  readonly unitId: string;
  readonly types: readonly PokemonType[];
  readonly prototypeProfile: PrototypeProfile;
}
export interface PokemonCardCatalog {
  readonly schemaVersion: 1;
  readonly source: Readonly<{ repository: string; revision: string; directory: string; typingPolicy: string; speciesPolicy: string }>;
  readonly types: readonly Readonly<{ id: PokemonType; nameKo: string }>[];
  readonly cards: readonly PokemonCard[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isType(value: unknown): value is PokemonType { return pokemonTypeIds.some(type => type === value); }
function isProfile(value: unknown): value is PrototypeProfile { return profileIds.some(profile => profile === value); }
function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`카드 데이터의 ${field} 값이 비어 있습니다.`);
  return value;
}

/** JSON을 타입 단언으로 통과시키지 않고, 카드 풀의 필수 계약과 중복을 한 번 검사합니다. */
export function loadPokemonCardCatalog(value: unknown): PokemonCardCatalog {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isRecord(value.source)
    || !Array.isArray(value.cards) || !Array.isArray(value.types) || !isRecord(value.prototypeProfiles)) {
    throw new Error('지원하지 않는 1세대 카드 데이터 형식입니다.');
  }
  const source = {
    repository: requiredString(value.source.repository, 'source.repository'),
    revision: requiredString(value.source.revision, 'source.revision'),
    directory: requiredString(value.source.directory, 'source.directory'),
    typingPolicy: requiredString(value.source.typingPolicy, 'source.typingPolicy'),
    speciesPolicy: requiredString(value.source.speciesPolicy, 'source.speciesPolicy'),
  };
  if (!/^[a-f0-9]{40}$/.test(source.revision) || source.typingPolicy !== 'current-default-form'
    || source.speciesPolicy !== 'generation-i-001-151') throw new Error('카드 원본 버전/타입 정책이 잘못되었습니다.');
  for (const id of profileIds) if (!isRecord(value.prototypeProfiles[id])) throw new Error(`임시 프로필 누락: ${id}`);
  const types = value.types.map(item => {
    if (!isRecord(item) || !isType(item.id)) throw new Error('알 수 없는 포켓몬 타입입니다.');
    return Object.freeze({ id: item.id, nameKo: requiredString(item.nameKo, 'type.nameKo') });
  });
  if (types.length !== 18 || new Set(types.map(type => type.id)).size !== 18) throw new Error('타입 목록이 누락되거나 중복되었습니다.');
  const ids = new Set<string>(); const unitIds = new Set<string>();
  const cards = value.cards.map((item, index): PokemonCard => {
    if (!isRecord(item) || item.kind !== 'unit' || item.generation !== 1 || item.dexNumber !== index + 1
      || item.id !== `pokemon-${String(index + 1).padStart(3, '0')}` || !isProfile(item.prototypeProfile)
      || !Array.isArray(item.types) || item.types.length < 1 || item.types.length > 2) throw new Error(`카드 ${index + 1}의 형식/도감 순서가 잘못되었습니다.`);
    const cardTypes = item.types.map(type => { if (!isType(type)) throw new Error('잘못된 카드 타입'); return type; });
    if (new Set(cardTypes).size !== cardTypes.length) throw new Error('카드 타입이 중복되었습니다.');
    const unitId = requiredString(item.unitId, 'unitId');
    if (ids.has(item.id) || unitIds.has(unitId)) throw new Error('카드/유닛 ID가 중복되었습니다.');
    ids.add(item.id); unitIds.add(unitId);
    return Object.freeze({ id: item.id, kind: 'unit', dexNumber: index + 1, generation: 1,
      nameKo: requiredString(item.nameKo, 'nameKo'), nameEn: requiredString(item.nameEn, 'nameEn'),
      unitId, types: Object.freeze(cardTypes), prototypeProfile: item.prototypeProfile });
  });
  if (cards.length !== 151) throw new Error('1세대 카드 풀은 151종이어야 합니다.');
  return Object.freeze({ schemaVersion: 1, source: Object.freeze(source), types: Object.freeze(types), cards: Object.freeze(cards) });
}

export const pokemonCardCatalog = loadPokemonCardCatalog(rawCatalog);
export const pokemonCards = pokemonCardCatalog.cards;
const cardsById = new Map(pokemonCards.map(card => [card.id, card]));
export function findPokemonCard(id: string): PokemonCard | undefined { return cardsById.get(id); }

/** 덱 선택 화면에서 사용할 최소 조회 함수입니다. 전투 편성/덱 크기 규칙은 포함하지 않습니다. */
export function findPokemonCards(query = '', type?: PokemonType): PokemonCard[] {
  const keyword = query.trim().toLowerCase();
  return pokemonCards.filter(card => (!type || card.types.includes(type)) && (!keyword
    || [card.nameKo, card.nameEn, card.unitId, card.id, String(card.dexNumber), String(card.dexNumber).padStart(3, '0')]
      .some(text => text.toLowerCase().includes(keyword))));
}
