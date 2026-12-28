import { addDeckCard, countCards, createPrototypeCollection, createSampleDeck, removeDeckCard, validateDeck } from './core/deck';
import type { Deck } from './core/deck';
import { findPokemonCard, findPokemonCards, pokemonCardCatalog, pokemonCards } from './core/pokemon-cards';
import type { PokemonCard } from './core/pokemon-cards';
import { findPokemonUnit } from './core/pokemon-units';
import { describeSkill, getCardSkill } from './core/skills';
import { escapeHtml as esc, portrait } from './ui/card-art';
import './style.css';
import './ui/app.css';

const root = document.querySelector<HTMLElement>('#view');
const shell = document.querySelector<HTMLElement>('#app');
if (!root || !shell) throw new Error('앱 진입점이 없습니다.');
const view = root;
const app = shell;
const collection = createPrototypeCollection();
const decks: Deck[] = [createSampleDeck()];
let nextDeckId = 2;
let leaveBattle: (() => void) | null = null;
let navigationVersion = 0;
let pageEvents = new AbortController();

function heading(kicker: string, title: string, description: string): string {
  return `<div class="page-heading"><span class="eyebrow">${kicker}</span><h1>${title}</h1><p>${description}</p></div>`;
}
function bindButton(id: string, action: () => void): void {
  view.querySelector(`#${id}`)?.addEventListener('click', action, { signal: pageEvents.signal });
}
function prepare(page: string): void {
  // 화면을 떠날 때 이전 DOM 입력과 Phaser 수명을 끝냅니다. 늦게 완료된 import도 무시합니다.
  navigationVersion++; leaveBattle?.(); leaveBattle = null;
  pageEvents.abort(); pageEvents = new AbortController();
  app.classList.remove('is-battle');
  document.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(button => button.setAttribute('aria-current', button.dataset.page === page ? 'page' : 'false'));
  view.scrollTop = 0;
}
function home(): void {
  prepare('home');
  view.innerHTML = `<section class="home-hero"><div><span class="eyebrow">CROSSOVER DEFENSE / FIELD TERMINAL</span><h1>작은 카드에서,<br>당신의 방어선으로.</h1><p>포켓몬을 모으고 덱을 편성해 전장에 나서세요.</p><button id="home-battle" class="primary">전투 준비 →</button><div class="home-stats"><span><b>151</b> 카드 종류</span><span><b>453</b> 임시 보유 카드</span><span><b>${decks.length}</b> 편성 덱</span></div></div><div class="hero-emblem">${portrait('pikachu','#f5cc55')}<span>01 / FIRST CONTACT</span></div></section><section class="menu-grid"><button id="home-cards" class="menu-tile"><span>02 / COLLECTION</span><h2>카드</h2><p>덱 편성 · 전체 카드 일람</p><b>↗</b></button><button id="home-gacha" class="menu-tile"><span>03 / RECRUITMENT</span><h2>뽑기 <small>준비 중</small></h2><p>아직 구현되지 않은 기능입니다.</p><b>↗</b></button></section>`;
  bindButton('home-battle', () => deckList(true)); bindButton('home-cards', cardsHub); bindButton('home-gacha', gacha);
}
function cardsHub(): void {
  prepare('cards');
  view.innerHTML = heading('COLLECTION', '카드 관리', '가지고 있는 카드로 다음 전투를 준비하세요.') + `<section class="menu-grid"><button id="open-decks" class="menu-tile"><span>DECK BUILDER</span><h2>덱 편성</h2><p>40장 덱 만들기 · 현재 ${decks.length}개</p><b>→</b></button><button id="open-catalog" class="menu-tile"><span>CARD LIBRARY</span><h2>카드 일람</h2><p>151종 · 각 3장 임시 보유</p><b>→</b></button></section>`;
  bindButton('open-decks', () => deckList(false)); bindButton('open-catalog', catalog);
}
function gacha(): void {
  prepare('gacha'); view.innerHTML = heading('RECRUITMENT', '뽑기', '새로운 동료를 만나는 곳') + `<div class="empty-state"><span>◇</span><h2>준비 중입니다</h2><p>현재는 모든 카드가 3장씩 지급됩니다.<br>뽑기와 재화 시스템은 아직 구현하지 않았습니다.</p><button id="gacha-back">메인으로</button></div>`;
  bindButton('gacha-back', home);
}
function deckList(forBattle: boolean): void {
  prepare(forBattle ? 'battle' : 'cards');
  view.innerHTML = heading(forBattle ? 'OPERATION / DECK SELECT' : 'DECK BUILDER', forBattle ? '출전 덱 선택' : '나의 덱', forBattle ? '정확히 40장으로 편성된 덱만 전투에 사용할 수 있습니다.' : '40장 미만·초과 상태도 편집 완료할 수 있습니다.') + `<div class="page-actions"><button id="new-deck">+ 새 덱 만들기</button><button id="deck-back" class="muted">카드 관리</button></div><div class="deck-list">${decks.map(deck => {
    const errors = validateDeck(deck, collection);
    return `<article class="deck-tile"><div class="deck-symbol">▱</div><div><span class="eyebrow">${errors.length ? 'INCOMPLETE' : 'READY'}</span><h2>${esc(deck.name)}</h2><p class="${errors.length ? 'warning' : 'ready-text'}">${deck.cardIds.length} / 40장 · ${errors.length ? '전투 사용 불가' : '전투 사용 가능'}</p><small>${countCards(deck.cardIds).size}종 편성</small></div><div class="deck-buttons"><button data-edit="${deck.id}">편집</button>${forBattle ? `<button data-launch="${deck.id}" class="primary" ${errors.length ? 'disabled' : ''}>이 덱으로 출전 →</button>` : ''}</div></article>`;
  }).join('')}</div>`;
  bindButton('new-deck', () => { const deck = { id: `deck-${nextDeckId++}`, name: `새 덱 ${decks.length + 1}`, cardIds: [] }; decks.push(deck); editDeck(deck); });
  bindButton('deck-back', cardsHub);
  view.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(button => button.addEventListener('click', () => { const deck = decks.find(deck => deck.id === button.dataset.edit); if (deck) editDeck(deck); }, { signal: pageEvents.signal }));
  view.querySelectorAll<HTMLButtonElement>('[data-launch]').forEach(button => button.addEventListener('click', () => { const deck = decks.find(deck => deck.id === button.dataset.launch); if (deck) void enterBattle(deck); }, { signal: pageEvents.signal }));
}
function cardMarkup(card: PokemonCard, editing: boolean, count = 0): string {
  const unit = findPokemonUnit(card.unitId);
  if (!unit) return '';
  const types = card.types.map(id => pokemonCardCatalog.types.find(type => type.id === id)?.nameKo ?? id).join(' / ');
  return `<article class="library-card" style="--pokemon-color:${unit.color}"><div class="library-top"><span>No.${String(card.dexNumber).padStart(3,'0')}</span><strong>${unit.cost}<small> DP</small></strong></div><div class="library-art">${portrait(card.unitId, unit.color)}</div><h3>${esc(card.nameKo)}</h3><p>${esc(types)}</p><small>${unit.role} · 공격 ${unit.attack}</small><p class="library-skill">${esc(describeSkill(getCardSkill(card.id)))}</p><div class="library-bottom"><span>보유 ${collection.get(card.id) ?? 0}장${editing ? ` · 편성 ${count}` : ''}</span>${editing ? `<button data-add="${card.id}" aria-label="${esc(card.nameKo)} 한 장 추가" ${count >= (collection.get(card.id) ?? 0) ? 'disabled' : ''}>+</button>` : ''}</div></article>`;
}
function filters(): string {
  return `<div class="catalog-filters"><label>이름 / 도감 번호<input id="card-search" type="search" placeholder="피카츄 또는 025" autocomplete="off"></label><label>타입<select id="type-filter"><option value="">모든 타입</option>${pokemonCardCatalog.types.map(type => `<option value="${type.id}">${type.nameKo}</option>`).join('')}</select></label><span id="filtered-count"></span></div>`;
}
function bindFilters(render: () => void): void {
  view.querySelector('#card-search')?.addEventListener('input', render, { signal: pageEvents.signal });
  view.querySelector('#type-filter')?.addEventListener('change', render, { signal: pageEvents.signal });
}
function filteredCards(): PokemonCard[] {
  const query = view.querySelector<HTMLInputElement>('#card-search')?.value ?? '';
  const value = view.querySelector<HTMLSelectElement>('#type-filter')?.value;
  const type = pokemonCardCatalog.types.find(type => type.id === value)?.id;
  return findPokemonCards(query, type);
}
function catalog(): void {
  prepare('cards');
  view.innerHTML = heading('CARD LIBRARY', '카드 일람', '1세대 151종 · 각 3장 보유 · 전투 능력치는 임시 값입니다.') + `<button id="catalog-back" class="muted">← 카드 관리</button>${filters()}<div id="catalog-grid" class="catalog-grid"></div>`;
  const render = (): void => {
    const result = filteredCards();
    const grid = view.querySelector('#catalog-grid'); if (grid) grid.innerHTML = result.map(card => cardMarkup(card, false)).join('') || '<p>검색 결과가 없습니다.</p>';
    const count = view.querySelector('#filtered-count'); if (count) count.textContent = `${result.length} / ${pokemonCards.length}종`;
  };
  bindFilters(render); bindButton('catalog-back', cardsHub); render();
}
function editDeck(deck: Deck): void {
  prepare('cards');
  view.innerHTML = heading('DECK EDITOR', '덱 편성', '카드의 +로 추가하고, 편성 목록의 −로 제거하세요. 각 카드 최대 3장입니다.') + `<div class="editor-toolbar"><label>덱 이름<input id="deck-name" maxlength="40" value="${esc(deck.name)}"></label><div id="deck-validity" role="status"></div><button id="finish-deck" class="primary">편집 완료</button></div>${filters()}<div class="editor-layout"><div id="catalog-grid" class="catalog-grid"></div><aside class="deck-contents"><h2>편성 목록 <small id="deck-count"></small></h2><div id="selected-cards"></div></aside></div>`;
  const render = (): void => {
    const counts = countCards(deck.cardIds); const result = filteredCards();
    const grid = view.querySelector('#catalog-grid'); if (grid) grid.innerHTML = result.map(card => cardMarkup(card, true, counts.get(card.id) ?? 0)).join('') || '<p>검색 결과가 없습니다.</p>';
    const selected = view.querySelector('#selected-cards');
    if (selected) selected.innerHTML = [...counts].map(([id,count]) => { const card = findPokemonCard(id); return `<div class="selected-row"><span>${esc(card?.nameKo ?? id)}</span><b>×${count}</b><button data-remove="${id}" aria-label="${esc(card?.nameKo ?? id)} 한 장 제거">−</button></div>`; }).join('') || '<p class="subtle">아직 편성한 카드가 없습니다.</p>';
    const count = view.querySelector('#deck-count'); if (count) count.textContent = `${deck.cardIds.length} / 40`;
    const errors = validateDeck(deck, collection);
    const validity = view.querySelector('#deck-validity'); if (validity) { validity.className = errors.length ? 'warning' : 'ready-text'; validity.textContent = errors.length ? `${deck.cardIds.length} / 40장 · 편집 완료 가능 / 전투 불가` : '40 / 40장 · 전투 사용 가능'; }
    const filtered = view.querySelector('#filtered-count'); if (filtered) filtered.textContent = `${result.length}종`;
  };
  // 목록을 갱신해도 검색창 포커스와 스크롤을 유지하도록 입력 이벤트는 상위에 한 번만 바인딩합니다.
  view.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const add = event.target.closest<HTMLButtonElement>('[data-add]');
    const remove = event.target.closest<HTMLButtonElement>('[data-remove]');
    if (add?.dataset.add) { addDeckCard(deck, add.dataset.add, collection); render(); }
    if (remove?.dataset.remove) { removeDeckCard(deck, remove.dataset.remove); render(); }
  }, { signal: pageEvents.signal });
  const name = view.querySelector<HTMLInputElement>('#deck-name');
  name?.addEventListener('input', () => { deck.name = name.value.trim() || '이름 없는 덱'; }, { signal: pageEvents.signal });
  bindButton('finish-deck', () => deckList(false)); bindFilters(render); render();
}
async function enterBattle(deck: Deck): Promise<void> {
  if (validateDeck(deck, collection).length) { deckList(true); return; }
  prepare('battle'); const version = navigationVersion;
  view.innerHTML = '<div class="empty-state"><h2>전투 준비 중…</h2></div>';
  try {
    const { mountBattle } = await import('./ui/battle-screen');
    if (version !== navigationVersion) return;
    app.classList.add('is-battle');
    leaveBattle = mountBattle(view, deck, collection, () => deckList(true));
  } catch (error) {
    if (version !== navigationVersion) return;
    app.classList.remove('is-battle');
    view.innerHTML = `<div class="empty-state"><h2>전투에 입장하지 못했습니다.</h2><p>${esc(error instanceof Error ? error.message : '알 수 없는 오류')}</p><button id="load-back">덱 선택으로</button></div>`;
    bindButton('load-back', () => deckList(true));
  }
}
document.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.page === 'home') home();
  if (button.dataset.page === 'cards') cardsHub();
  if (button.dataset.page === 'battle') deckList(true);
  if (button.dataset.page === 'gacha') gacha();
}));
home();
if (import.meta.hot) import.meta.hot.dispose(() => { pageEvents.abort(); leaveBattle?.(); });
