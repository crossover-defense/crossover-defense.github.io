import type { Battle, Direction, Pokemon } from '../core/battle';
import type { Skill, SkillPreview, SkillTarget } from '../core/skills';
import type { BattleScene } from '../game/BattleScene';
import { cardActionAtPoint, PlacementState } from './placement-state';
import type { CardAction } from './placement-state';

interface PlacementElements {
  field: HTMLElement; overlay: HTMLElement; compass: HTMLElement; cancel: HTMLButtonElement;
  ghost: HTMLElement; hint: HTMLElement; status: HTMLElement;
  actionMenu: HTMLElement; actionHint: HTMLElement;
  skillInfo: HTMLElement; skillConfirm: HTMLButtonElement;
}
interface CardActions {
  skillFor(id: string): Skill | null;
  skillError(id: string): string | null;
  previewSkill(id: string, target?: SkillTarget): SkillPreview | null;
  castSkill(id: string, target?: SkillTarget): string | null;
  recoverPP(id: string): string | null;
}
export interface PlacementController {
  cancel(message?: string): void;
  reserve(x: number, y: number): void;
  confirmDirection(direction: Direction): void;
  render(): void;
  dispose(): void;
}
export interface PlacementChoice { readonly id: string; readonly pokemon: Pokemon }

/** 한 카드의 동작 선택과 배치/기술 대상 선택을 연결합니다. 자원 판정은 세션에 맡깁니다. */
export function bindPlacement(state: PlacementState, scene: BattleScene, getBattle: () => Battle,
  choices: readonly PlacementChoice[], cards: ReadonlyMap<string, HTMLButtonElement>, ui: PlacementElements,
  onChange: () => void, onDeploy: (id: string, x: number, y: number, direction: Direction) => string | null,
  actions: CardActions): PlacementController {
  const events = new AbortController();
  const options = { signal: events.signal };
  let mode: 'action' | 'skill' | 'deploy' = 'action';
  let pointer: { id: number; target: HTMLElement; kind: 'position' | 'direction' | 'action' | 'skill' } | null = null;
  let lastPosition = { x: 0, y: 0 };
  let actionCandidate: CardAction | null = null;
  let target: SkillTarget | undefined;

  function release(): void {
    const previous = pointer; pointer = null;
    if (previous?.target.hasPointerCapture(previous.id)) previous.target.releasePointerCapture(previous.id);
  }
  function syncPreview(): void {
    scene.placementActive = state.active; scene.placementMode = mode;
    scene.placementTile = state.tile; scene.placementDirection = state.direction;
    scene.skillPreview = mode === 'skill' && state.pokemonId ? actions.previewSkill(state.pokemonId, target) : null;
  }
  function clearUi(): void {
    ui.overlay.hidden = true; ui.ghost.hidden = true; ui.actionMenu.hidden = true;
    ui.skillInfo.hidden = true; ui.skillConfirm.hidden = true;
    ui.field.classList.remove('placing');
  }
  function cancel(message = '카드 사용을 취소했습니다. 카드·PP·코스트는 사용하지 않았습니다.'): void {
    release(); state.cancel(); scene.selectedPokemon = null; target = undefined; actionCandidate = null;
    mode = 'action'; syncPreview(); clearUi();
    if (message) ui.status.textContent = message;
    onChange();
  }
  function begin(choice: PlacementChoice): void {
    state.begin(choice.id); mode = 'action'; scene.selectedPokemon = choice.pokemon; scene.selectedUnit = null;
    ui.ghost.innerHTML = `${cards.get(choice.id)?.querySelector('svg')?.outerHTML ?? ''}<strong>${choice.pokemon.name}</strong>`;
    ui.status.textContent = '누른 채 좌측 기술 / 상단 PP 회복 / 우측 배치 영역으로 끌어 놓으세요. 영역 밖에 놓으면 취소합니다.';
    ui.field.classList.add('placing'); syncPreview(); onChange();
  }
  function reserve(x: number, y: number): void {
    if (mode !== 'deploy' || !scene.selectedPokemon || state.phase !== 'dragging') return;
    const error = getBattle().deploymentError(scene.selectedPokemon,x,y);
    if (error) { cancel(error); return; }
    state.move({x,y}); state.reserve();
    ui.status.textContent = '배치 위치 예약 · 중앙에서 방향으로 끌어 확정하거나 X로 취소하세요.';
    render(); onChange();
  }
  function confirm(): void {
    const intent = state.intent(); if (!intent || mode !== 'deploy') return;
    const error = onDeploy(intent.pokemonId,intent.tile.x,intent.tile.y,intent.direction);
    if (error) { cancel(error); return; }
    scene.selectedUnit = getBattle().units.at(-1)?.id ?? null;
    cancel('배치 완료 · 이 카드는 철수/사망 시 묘지로 이동합니다.');
  }
  function confirmDirection(direction: Direction): void {
    if (state.phase === 'direction' && mode === 'deploy') { state.direction = direction; confirm(); }
  }
  function chooseAction(action: 'skill' | 'recover' | 'deploy'): void {
    if (mode !== 'action' || !state.pokemonId) return;
    if (action === 'recover') {
      const error = actions.recoverPP(state.pokemonId);
      if (error) { ui.status.textContent = error; return; }
      cancel('PP 회복 카드 사용 완료 · 카드가 묘지로 이동하고 손패를 보충했습니다.');
    } else if (action === 'skill') {
      const error = actions.skillError(state.pokemonId);
      if (error) { ui.status.textContent = error; return; }
      mode = 'skill'; target = undefined;
      ui.status.textContent = '기술 대상을 지정해 주세요. 지정 전에는 PP와 카드를 사용하지 않습니다.';
      render(); onChange();
    } else {
      mode = 'deploy'; state.move(null);
      // 동작 드롭 위치와 실제 배치 타일은 별개입니다. 우측 영역 선택 뒤 전체 맵에서 위치를 고릅니다.
      render(); ui.status.textContent = '배치할 타일을 누르거나 끌어 놓은 뒤 방향을 지정하세요.'; onChange();
    }
  }
  function setTarget(x: number, y: number): void {
    const skill = state.pokemonId && actions.skillFor(state.pokemonId);
    if (!skill || skill.scope === 'all') return;
    target = scene.skillTargetAtClient(x,y,skill.side,skill.scope === 'area');
  }
  function confirmSkill(): void {
    if (mode !== 'skill' || !state.pokemonId) return;
    const error = actions.castSkill(state.pokemonId,target);
    if (error) { ui.status.textContent = error; render(); return; }
    cancel('기술 사용 완료 · PP를 소모하고 카드를 묘지로 이동했습니다.');
  }
  function positionPanel(panel: HTMLElement): void {
    const position = state.tile && scene.tileClientPosition(state.tile);
    if (!position) return;
    const bounds = ui.field.getBoundingClientRect();
    const halfWidth = Math.min(panel.offsetWidth / 2 + 5,bounds.width / 2);
    const halfHeight = Math.min(panel.offsetHeight / 2 + 5,bounds.height / 2);
    panel.style.left = `${Math.max(halfWidth,Math.min(position.x-bounds.left,bounds.width-halfWidth))}px`;
    panel.style.top = `${Math.max(halfHeight,Math.min(position.y-bounds.top,bounds.height-halfHeight))}px`;
  }
  function render(): void {
    syncPreview();
    // 카드 pointerdown 직후부터 영역을 표시합니다. 첫 드롭으로 바로 동작을 결정합니다.
    ui.overlay.hidden = !state.active;
    ui.compass.hidden = !(mode === 'deploy' && state.phase === 'direction');
    ui.actionMenu.hidden = !(mode === 'action' && state.active);
    ui.skillInfo.hidden = mode !== 'skill' || !state.active;
    ui.skillConfirm.hidden = true;
    ui.ghost.hidden = !state.active || (pointer?.kind !== 'position' && pointer?.kind !== 'action') || (mode === 'deploy' && !!state.tile);
    if (!ui.ghost.hidden) { ui.ghost.style.left = `${lastPosition.x}px`; ui.ghost.style.top = `${lastPosition.y}px`; }
    if (!ui.actionMenu.hidden) {
      ui.actionMenu.dataset.action = actionCandidate ?? '';
      ui.actionMenu.querySelectorAll<HTMLButtonElement>('[data-card-action]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cardAction === actionCandidate)));
      const skill = state.pokemonId && actions.skillFor(state.pokemonId);
      ui.actionHint.textContent = skill ? `${skill.name} · ${skill.ppCost} PP` : '동작을 선택하세요';
    }
    if (!ui.compass.hidden) {
      positionPanel(ui.compass); ui.compass.dataset.facing = state.direction ?? '';
      ui.hint.textContent = state.direction ? '놓으면 해당 방향으로 배치' : '중앙에서 방향으로 드래그';
    }
    if (!ui.skillInfo.hidden) {
      const preview = scene.skillPreview;
      if (preview) {
        const skill = preview.skill;
        const scope = skill.scope === 'all' ? '전체' : skill.scope === 'area' ? `반경 ${skill.radius}칸` : '단일';
        ui.skillInfo.textContent = `${skill.name} · ${skill.ppCost} PP · ${skill.side === 'enemy' ? '적' : '아군'} ${scope} · ${skill.effect === 'damage' ? `피해 ${skill.power}` : `공격 +${skill.power} / ${skill.duration}초`}\n${preview.error ?? (skill.scope === 'all' ? '확정 버튼을 누르면 사용합니다.' : '표시된 대상을 클릭/드래그해 사용합니다.')}`;
        ui.skillConfirm.hidden = skill.scope !== 'all';
        ui.skillConfirm.disabled = !!preview.error;
      }
    }
  }
  function capture(event: PointerEvent, targetElement: HTMLElement, kind: 'position' | 'direction' | 'action' | 'skill'): void {
    event.preventDefault(); pointer = {id:event.pointerId,target:targetElement,kind}; targetElement.setPointerCapture(event.pointerId);
  }
  for (const choice of choices) {
    const card = cards.get(choice.id); if (!card) continue;
    card.addEventListener('pointerdown',event => {
      if (!event.isPrimary || event.button !== 0 || card.disabled || pointer) return;
      cancel(''); lastPosition = {x:event.clientX,y:event.clientY}; begin(choice); capture(event,card,'action'); render();
    },options);
    card.addEventListener('click',event => { if (event.detail === 0 && !card.disabled) { cancel(''); begin(choice); } },options);
    card.addEventListener('dragstart',event=>event.preventDefault(),options);
    card.addEventListener('lostpointercapture',event=>{ if(pointer?.id===event.pointerId) cancel(); },options);
  }
  ui.field.addEventListener('pointerdown',event => {
    if (!state.active || pointer || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element) || event.target.closest('button')) return;
    if (mode === 'skill') {
      // 전체기는 별도 확정 버튼으로만 사용해 맵을 살피다가 우발적으로 소모되지 않게 합니다.
      if (state.pokemonId && actions.skillFor(state.pokemonId)?.scope === 'all') return;
      setTarget(event.clientX,event.clientY); capture(event,ui.field,'skill');
    }
    else if (mode === 'deploy' && state.phase === 'direction') capture(event,ui.field,'direction');
    else if (mode === 'deploy' && state.phase === 'dragging') capture(event,ui.field,'position');
    render();
  },options);
  ui.field.addEventListener('lostpointercapture',event=>{ if(pointer?.id===event.pointerId) cancel(); },options);
  function updateGesture(event: PointerEvent): void {
    if (!pointer) return;
    lastPosition = {x:event.clientX,y:event.clientY};
    if (pointer.kind === 'position') state.move(scene.tileAtClient(event.clientX,event.clientY));
    else if (pointer.kind === 'skill') setTarget(event.clientX,event.clientY);
    else if (pointer.kind === 'action') {
      const regions = [...ui.actionMenu.querySelectorAll<HTMLButtonElement>('[data-card-action]')].flatMap<{ action: CardAction; bounds: DOMRect }>(button => {
        const action = button.dataset.cardAction;
        return action === 'skill' || action === 'recover' || action === 'deploy' ? [{ action, bounds: button.getBoundingClientRect() }] : [];
      });
      actionCandidate = cardActionAtPoint(event.clientX,event.clientY,regions,[ui.cancel.getBoundingClientRect()]);
    } else {
      const rect = ui.compass.getBoundingClientRect();
      const dx = event.clientX-rect.left-rect.width/2; const dy = event.clientY-rect.top-rect.height/2;
      state.aim(dx,dy);
    }
  }
  window.addEventListener('pointermove',event=>{
    if (event.pointerId === pointer?.id) updateGesture(event);
    else if (!pointer && mode === 'skill' && state.active) setTarget(event.clientX,event.clientY);
    else return;
    render(); onChange();
  },options);
  window.addEventListener('pointerup',event=>{
    if(event.pointerId!==pointer?.id) return;
    updateGesture(event); const kind = pointer.kind; release();
    if(kind==='position') {
      const tile=scene.tileAtClient(event.clientX,event.clientY);
      if(!tile) cancel('전장 밖에 놓아 카드 사용을 취소했습니다.');
      else if(mode==='deploy') reserve(tile.x,tile.y);
    } else if(kind==='action') {
      if(actionCandidate) chooseAction(actionCandidate); else cancel('동작 영역 밖에 놓아 카드 사용을 취소했습니다.');
    } else if(kind==='skill') confirmSkill();
    else if(state.direction) confirm(); else { render(); ui.status.textContent='방향을 충분히 끌어 지정해 주세요.'; }
  },options);
  window.addEventListener('pointercancel',event=>{ if(event.pointerId===pointer?.id) cancel(); },options);
  window.addEventListener('blur',()=>{ if(state.active) cancel(); },options);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden&&state.active) cancel(); },options);
  document.addEventListener('keydown',event=>{ if(event.key==='Escape'&&state.active){ event.preventDefault(); cancel(); } },options);
  ui.cancel.addEventListener('click',()=>cancel(),options);
  ui.skillConfirm.addEventListener('click',confirmSkill,options);
  ui.actionMenu.querySelectorAll<HTMLButtonElement>('[data-card-action]').forEach(button=>button.addEventListener('click',()=>{
    const action=button.dataset.cardAction;
    if(action==='skill'||action==='recover'||action==='deploy') chooseAction(action);
  },options));
  ui.compass.querySelectorAll<HTMLButtonElement>('[data-facing]').forEach(button=>button.addEventListener('click',()=>{
    const direction=button.dataset.facing;
    if(direction==='east'||direction==='west'||direction==='north'||direction==='south') confirmDirection(direction);
  },options));
  return { cancel,reserve,confirmDirection,render,dispose:()=>{ release(); state.cancel(); mode='action'; syncPreview(); events.abort(); clearUi(); } };
}
