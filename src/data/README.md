# 콘텐츠 데이터

## 1세대 카드 풀

- `pokemon-cards.json`: 도감 001~151, 고유 카드 ID, 한글/영문 이름, 기본 형태 타입, 전투 유닛 연결, 임시 프로필, 원본 커밋.
- `pokemon.json`: 151종의 실제 전투용 임시 능력치. 기존 `Pokemon` 타입을 그대로 사용합니다.
- `prototype-roster.json`: 이전 4종 편성 예제(보관용). 현재 전투는 사용자가 선택한 덱의 손패로 구성합니다.
- `stage.json`: 맵·경로·적 설정. 이번 카드 추가로 변경하지 않았습니다.

`id: pokemon-025`는 덱에 보관하는 안정적인 카드 ID, `unitId: pikachu`는 전투 모듈에 전달할 유닛 ID입니다. 이름을 바꾸거나 목록을 정렬해도 ID를 변경하지 않습니다. 같은 종의 별도 카드 버전이 필요해지면 새 ID를 부여합니다. 현재는 각 3장을 보유하며 정확히 40장인 덱만 전투에 사용할 수 있습니다. 손패는 9슬롯, 카드 한 장 배치 성공 시 자동 드로우합니다. 소진 후 재순환은 없습니다.

1세대는 **처음 등장한 종 151종**의 범위를 뜻합니다. 타입은 현행 기본 형태 기준이므로 삐삐는 페어리, 코일은 전기/강철입니다. 1세대 당시 타입 재현이나 리전폼·메가진화는 포함하지 않습니다. 타입은 현재 분류/검색 메타데이터이며 전투 상성을 추가하지 않습니다.

## 임시 밸런스

사용자 승인에 따라 기존 4종의 수치를 재사용했습니다. 크기·진화·전설 여부·원작 종족값에 따른 보정은 없습니다. 모든 역할은 실제 포켓몬/명일방주의 확정 역할이 아닌 테스트용 분류입니다. 기본 타입(첫 슬롯)으로 아래 프로필을 결정합니다.

| 프로필 | 기준 | HP / 공격 / 간격 / 코스트 | 지형·범위·저지 |
| --- | --- | --- | --- |
| electric-ranged | 전기·에스퍼·고스트·얼음·드래곤·페어리·비행 | 400 / 115 / 1.1초 / 12 | 높은 타일·전방3/좌우1·0 |
| fire-ranged | 불꽃 | 400 / 155 / 1.5초 / 14 | 높은 타일·전방3/좌우1·0 |
| water-defender | 물·바위·땅·강철 | 1400 / 50 / 1.4초 / 12 | 지상·전방1/좌우0·3 |
| grass-blocker | 나머지 타입 | 950 / 65 / 1.3초 / 10 | 지상·전방1/좌우0·2 |

151종의 이미지·애니메이션은 데이터에 포함하지 않습니다. 기존 4종의 임시 그림과 나머지 종의 공통 표식/이름 라벨을 사용합니다.

## 사용

```ts
import { pokemonCards, findPokemonCard, findPokemonCards } from '../core/pokemon-cards';

const candidates = pokemonCards; // 151종, 도감 순서, 읽기 전용
const pikachu = findPokemonCard('pokemon-025'); // 없으면 undefined
const waterCards = findPokemonCards('', 'water');
const nameMatches = findPokemonCards('피카츄');
// 카드 → 전투 데이터 연결: pokemon.json에서 card.unitId와 같은 id를 조회합니다.
```

`src/core/pokemon-cards.ts`가 버전·필수 필드·ID·타입·151종 범위를 검사합니다. 메인 화면의 카드 일람/덱 편성에서 이 목록을 사용합니다. 덱은 원본 카드 ID, 전투 손패는 매 전투에 생성하는 별도 instanceId로 같은 카드의 복사본을 구분합니다.

## 원본과 재생성

출처: [PokéAPI 공식 데이터 저장소](https://github.com/PokeAPI/pokeapi/tree/e4f981e5cb03c1fe33d436b1ee8e1197fbb0af84/data/v2/csv), [API 문서](https://pokeapi.co/docs/v2).

실행·빌드에는 API 키·인터넷·추가 패키지가 필요하지 않습니다. 개발용 생성기만 원본 CSV 7개를 내려받습니다. 재생성은 네트워크가 가능한 환경에서 실행합니다.

```sh
node tools/import-pokemon.mjs e4f981e5cb03c1fe33d436b1ee8e1197fbb0af84
npm test
npm run typecheck
npm run build
```

생성기는 `pokemon-cards.json`과 `pokemon.json`을 **덮어씁니다**. 이후 직접 조정한 수치가 있다면 재생성 전에 변경 사항을 확인하세요. 프로필 기준을 지속적으로 바꾸려면 생성기의 profiles/profileFor도 함께 수정합니다. 원본 SHA를 고정해 재생성 결과를 재현하며, `tools/`는 게임 배포에 포함하지 않습니다.
