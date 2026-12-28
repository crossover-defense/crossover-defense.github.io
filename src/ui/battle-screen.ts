import Phaser from 'phaser';
import type { Direction, Stage } from '../core/battle';
import { BattleSession } from '../core/battle-session';
import type { Collection, Deck } from '../core/deck';
import { findPokemonCard } from '../core/pokemon-cards';
import { pokemonUnits, findPokemonUnit } from '../core/pokemon-units';
import { BattleScene } from '../game/BattleScene';
import { bindDisplay } from './display';
import { PlacementState } from './placement-state';
import { bindPlacement } from './placement';
import type { PlacementChoice, PlacementController } from './placement';
import stageData from '../data/stage.json';
import template from './battle.html?raw';
import { portrait } from './card-art';
import { describeSkill, getCardSkill } from '../core/skills';

/** 전투 화면에 들어올 때만 Phaser를 생성합니다. 나갈 때 모든 입력/Canvas를 정리합니다. */
export function mountBattle(root: HTMLElement, deck: Deck, collection: Collection, onExit: () => void): () => void {
root.innerHTML = template;
const events = new AbortController();
let disposed = false;
const snapshot: Deck = { ...deck, cardIds: [...deck.cardIds] };
const stage: Stage = stageData;
let session = new BattleSession(stage, pokemonUnits, snapshot, collection);
let battle = session.battle;
function element<T extends HTMLElement>(id: string): T {
  const node = root.querySelector<HTMLElement>(`#${id}`);
  if (!node) throw new Error(`필수 UI 누락: ${id}`);
  return node as T;
}
const status = element('status');
element('battle-deck-name').textContent = deck.name;
const cards = new Map<string, HTMLButtonElement>();
let lastUi = '';
const placementState = new PlacementState();
let placement: PlacementController | null = null;

const scene = new BattleScene(() => battle, (x, y) => {
  if (disposed) return;
  if (placementState.phase === 'dragging') {
    placement?.reserve(x, y);
  } else if (!placementState.active) {
    const unit = battle.units.find(item => item.x === x && item.y === y);
    scene.selectedUnit = unit?.id ?? null;
    status.textContent = unit ? `${unit.pokemon.name} 선택 · 철수 시 코스트는 반환되지 않습니다.` : '하단 포켓몬을 타일까지 드래그해 주세요.';
  }
  refresh();
}, refresh, dt => session.step(dt));

let handRevision = -1;
let choices: PlacementChoice[] = [];
function renderHand(): void {
  if (handRevision === session.cards.revision) return;
  placement?.dispose(); placement = null;
  handRevision = session.cards.revision;
  cards.clear(); choices = [];
  element('roster').replaceChildren();
  for (const handCard of session.cards.hand) {
    if (!handCard) {
      const empty = document.createElement('div'); empty.className = 'empty-hand'; empty.textContent = '빈 슬롯'; element('roster').append(empty); continue;
    }
    const definition = findPokemonCard(handCard.cardId);
    const pokemon = definition && findPokemonUnit(definition.unitId);
    if (!pokemon) throw new Error('손패 유닛 데이터가 없습니다.');
  const button = document.createElement('button');
  button.className = 'pokemon-card';
  button.style.setProperty('--pokemon-color', pokemon.color);
  button.setAttribute('aria-label', `${pokemon.name}, ${pokemon.role}, 코스트 ${pokemon.cost}`);
  button.innerHTML = `<div class="card-top"><span>${pokemon.element}</span><strong>${pokemon.cost}<small> DP</small></strong></div><div class="portrait">${portrait(pokemon.id, pokemon.color)}</div><div class="card-name"><strong>${pokemon.name}</strong><span>${pokemon.role}</span></div><span class="card-state">선택 가능</span>`;
  const skill = getCardSkill(handCard.cardId);
  button.title = `${pokemon.name} · 기술: ${skill.name} (${skill.ppCost} PP) · ↑ PP 회복 · → 배치 ${pokemon.cost} 코스트`;
  element('roster').append(button); cards.set(handCard.instanceId, button);
  choices.push({ id: handCard.instanceId, pokemon });
  }
  placement = bindPlacement(placementState, scene, () => battle, choices, cards, {
    field: element('battlefield'), overlay: element('placement-overlay'), compass: element('placement-compass'),
    cancel: element<HTMLButtonElement>('placement-cancel'), ghost: element('placement-ghost'), hint: element('placement-hint'), status,
    actionMenu: element('card-action-menu'), actionHint: element('card-action-hint'),
    skillInfo: element('skill-info'), skillConfirm: element<HTMLButtonElement>('skill-confirm'),
  }, refresh, (instanceId, x, y, direction) => session.deployCard(instanceId, x, y, direction), {
    skillFor: id => session.skillFor(id), skillError: id => session.skillError(id),
    previewSkill: (id,target) => session.previewSkill(id,target), castSkill: (id,target) => session.castSkill(id,target),
    recoverPP: id => session.recoverPP(id),
  });
}

function refresh(): void {
  if (disposed) return;
  renderHand();
  if ((battle.status === 'won' || battle.status === 'lost') && placementState.active) {
    placement?.cancel('전투가 종료되어 배치 예약을 취소했습니다.');
  }
  placement?.render();
  // 상태가 변했을 때만 DOM을 갱신해 Phaser의 매 프레임 렌더링과 비용을 분리합니다.
  const key = [battle.status, Math.floor(battle.cost), battle.life, battle.defeated, battle.leaked,
    Math.floor(battle.elapsed), battle.units.map(unit => `${unit.id}:${Math.ceil(unit.hp)}`).join(','),
    scene.selectedPokemon?.id, scene.selectedUnit, scene.paused, scene.speed, placementState.phase, placementState.direction, session.cards.revision, session.pp,
    battle.units.map(unit => unit.attackBuffs.map(buff=>Math.ceil(buff.remaining)).join(',')).join('|'),session.cards.graveyard.length].join('|');
  if (key === lastUi) return;
  lastUi = key;
  element('life').textContent = String(battle.life);
  element('enemies').textContent = `${battle.defeated + battle.leaked} / ${stage.enemy.count}`;
  element('enemies').title = `격파 ${battle.defeated} · 통과 ${battle.leaked}`;
  element('time').textContent = `${String(Math.floor(battle.elapsed / 60)).padStart(2, '0')}:${String(Math.floor(battle.elapsed % 60)).padStart(2, '0')}`;
  element('cost').textContent = String(Math.floor(battle.cost));
  element('slots').textContent = `${battle.units.length} / ${stage.deployLimit} 배치`;
  element('deck-remaining').textContent = String(session.cards.remaining);
  element('cards-used').textContent = String(session.cards.used);
  element('pp').textContent = `${session.pp} / ${session.maxPP}`;
  element('grave-count').textContent = String(session.cards.graveyard.length);
  element('grave-count').title = session.cards.graveyard.map(card=>findPokemonCard(card.cardId)?.nameKo ?? card.cardId).join(', ') || '묘지가 비어 있습니다.';
  element('reshuffle-count').textContent = String(session.cards.reshuffles);
  element('speed').textContent = placementState.active ? '0.1×' : `${scene.speed}×`;
  element<HTMLButtonElement>('speed').disabled = placementState.active;
  element('pause').textContent = scene.paused ? '계속 진행' : '일시정지';
  element<HTMLButtonElement>('pause').disabled = battle.status !== 'running';
  const deployed = battle.units.find(unit => unit.id === scene.selectedUnit);
  const selection = scene.selectedPokemon ?? deployed?.pokemon;
  element('selection-name').textContent = selection?.name ?? '포켓몬을 선택하세요';
  element('selection-detail').textContent = selection
    ? `${selection.terrain === 'high' ? '높은 타일' : '지상 타일'} · 공격 ${selection.attack} / ${selection.interval}초 · 전방 ${selection.range}칸 · 체력 ${deployed ? Math.ceil(deployed.hp) : selection.hp}${deployed ? ` / ${selection.hp}` : ''}`
    : '높은 타일에는 원거리, 지상에는 저지 유닛을 배치할 수 있습니다.';
  const selectedSkill = placementState.pokemonId && session.skillFor(placementState.pokemonId);
  if (selectedSkill) element('selection-detail').textContent += ` · ${describeSkill(selectedSkill)}`;
  element('retreat').hidden = !deployed || battle.status === 'won' || battle.status === 'lost';
  document.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.direction === placementState.direction));
    button.disabled = placementState.phase !== 'direction';
  });
  for (const choice of choices) {
    const pokemon = choice.pokemon;
    const card = cards.get(choice.id);
    if (!card) continue;
    const isDeployed = battle.units.some(unit => unit.pokemon.id === pokemon.id);
    // 배치 불가 카드도 기술/PP 회복으로 사용할 수 있으므로 카드 자체는 비활성화하지 않습니다.
    card.disabled = battle.status === 'won' || battle.status === 'lost';
    card.setAttribute('aria-pressed', String(placementState.pokemonId === choice.id));
    const label = card.querySelector('.card-state');
    if (label) label.textContent = isDeployed ? '기술 / PP' : battle.cost < pokemon.cost ? '배치 DP 부족' : '←기술 ↑PP →배치';
  }
  const overlay = element('battle-overlay');
  overlay.hidden = battle.status === 'running';
  overlay.classList.toggle('ready', battle.status === 'ready');
  const won = battle.status === 'won';
  element('overlay-tag').textContent = battle.status === 'ready' ? 'OPERATION READY' : won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  element('overlay-title').textContent = battle.status === 'ready' ? '방어선을 구축하세요' : won ? '작전 성공' : '방어선 돌파';
  element('overlay-description').textContent = battle.status === 'ready' ? '포켓몬을 타일로 드래그한 뒤 방향을 끌어 지정하세요.' : `격파 ${battle.defeated} · 통과 ${battle.leaked} · 남은 방어 수치 ${battle.life}`;
  element('battle-overlay').classList.toggle('placement-hidden', placementState.active);
  element('start').textContent = battle.status === 'ready' ? '작전 시작 →' : '다시 도전 →';
}
function reset(): void {
  placement?.cancel('');
  session = new BattleSession(stage, pokemonUnits, snapshot, collection);
  battle = session.battle; scene.clearBattle(); lastUi = ''; handRevision = -1;
  status.textContent = '초기 상태로 돌아왔습니다. 포켓몬을 배치하고 작전을 시작하세요.';
  refresh();
}
element('start').addEventListener('click', () => {
  if (battle.status !== 'ready') reset();
  else { battle.start(); status.textContent = '작전 진행 중 · 배치된 유닛을 선택하면 공격 범위를 확인할 수 있습니다.'; refresh(); }
}, { signal: events.signal });
element('pause').addEventListener('click', () => { scene.paused = !scene.paused; refresh(); }, { signal: events.signal });
element('speed').addEventListener('click', () => { scene.speed = scene.speed === 1 ? 2 : 1; refresh(); }, { signal: events.signal });
element('restart').addEventListener('click', reset, { signal: events.signal });
element('leave-battle').addEventListener('click', onExit, { signal: events.signal });
element('retreat').addEventListener('click', () => {
  if (scene.selectedUnit !== null) session.retreat(scene.selectedUnit);
  scene.selectedUnit = null; status.textContent = '철수했습니다. 코스트는 반환되지 않습니다.'; refresh();
}, { signal: events.signal });
element('cancel').addEventListener('click', () => { placement?.cancel(); scene.selectedUnit = null; refresh(); }, { signal: events.signal });
root.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(button => button.addEventListener('click', () => {
  const direction = button.dataset.direction;
  if (direction === 'east' || direction === 'west' || direction === 'south' || direction === 'north') placement?.confirmDirection(direction satisfies Direction);
  refresh();
}, { signal: events.signal }));

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: element('game'), backgroundColor: '#18232c',
  // Canvas는 가용 공간 전체를 사용하고, 전장의 비율 유지는 Scene의 카메라가 담당합니다.
  scale: { mode: Phaser.Scale.RESIZE, width: 1200, height: 600 },
  scene: [scene],
});
const unbindDisplay = bindDisplay(game, element('game'), element<HTMLButtonElement>('fullscreen'), status);
renderHand();
return () => { disposed = true; events.abort(); placement?.dispose(); unbindDisplay(); game.destroy(true); };
}

