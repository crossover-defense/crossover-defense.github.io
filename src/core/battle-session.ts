import { Battle } from './battle.js';
import type { Direction, Pokemon, Stage } from './battle.js';
import rules from '../data/combat-rules.json' with { type: 'json' };
import { getCardSkill } from './skills.js';
import type { Skill, SkillPreview, SkillTarget } from './skills.js';
import { CombatDeck, validateDeck } from './deck.js';
import type { Collection, Deck } from './deck.js';
import { findPokemonCard } from './pokemon-cards.js';

/** 카드 사용과 배치를 한 처리로 묶어 실패/취소 시 잘못된 드로우를 막습니다. */
export class BattleSession {
  readonly battle: Battle;
  readonly cards: CombatDeck;
  pp = rules.initialPP;
  readonly maxPP = rules.maxPP;
  private readonly fieldLinks = new Map<number, string>();
  constructor(stage: Stage, units: readonly Pokemon[], deck: Deck, collection: Collection, random: () => number = Math.random) {
    const errors = validateDeck(deck, collection);
    if (errors.length) throw new Error(errors.join('\n'));
    for (const id of deck.cardIds) {
      const card = findPokemonCard(id);
      if (!card || !units.some(unit => unit.id === card.unitId)) throw new Error(`전투 유닛 데이터 누락: ${id}`);
    }
    this.battle = new Battle(stage, units);
    this.cards = new CombatDeck(deck.cardIds, random);
  }
  deployCard(instanceId: string, x: number, y: number, direction: Direction): string | null {
    const handCard = this.cards.find(instanceId);
    const definition = handCard && findPokemonCard(handCard.cardId);
    if (!definition) return '손패에 없는 카드입니다.';
    const error = this.battle.deploy(definition.unitId, x, y, direction);
    if (error) return error;
    const unit = this.battle.units.at(-1);
    if (!unit) throw new Error('배치된 유닛이 없습니다.');
    // 배치 카드는 묘지 대신 필드 영역에 보관합니다. 철수/사망 때만 묘지로 옮깁니다.
    this.cards.consume(instanceId, 'field');
    this.fieldLinks.set(unit.id, instanceId);
    return null;
  }
  step(dt: number): void { this.battle.step(dt); this.syncFieldCards(); }
  retreat(unitId: number): void { this.battle.retreat(unitId); this.syncFieldCards(); }
  private syncFieldCards(): void {
    const alive = new Set(this.battle.units.map(unit => unit.id));
    for (const [unitId, instanceId] of this.fieldLinks) {
      if (!alive.has(unitId)) { this.cards.releaseField(instanceId); this.fieldLinks.delete(unitId); }
    }
  }
  recoverPP(instanceId: string): string | null {
    if (this.battle.status === 'won' || this.battle.status === 'lost') return '종료된 전투입니다.';
    if (!this.cards.find(instanceId)) return '손패에 없는 카드입니다.';
    this.pp = Math.min(this.maxPP, this.pp + rules.ppRecoveryPerCard);
    this.cards.consume(instanceId, 'grave');
    return null;
  }
  skillFor(instanceId: string): Skill | null {
    const card = this.cards.find(instanceId);
    return card ? getCardSkill(card.cardId) : null;
  }
  skillError(instanceId: string): string | null {
    if (this.battle.status === 'won' || this.battle.status === 'lost') return '종료된 전투입니다.';
    const skill = this.skillFor(instanceId);
    if (!skill) return '손패에 없는 카드입니다.';
    if (this.pp < skill.ppCost) return `PP가 부족합니다. ${skill.ppCost} PP가 필요합니다.`;
    return null;
  }
  previewSkill(instanceId: string, target?: SkillTarget): SkillPreview | null {
    const skill = this.skillFor(instanceId);
    if (!skill) return null;
    const result: SkillPreview = { skill, point: null, enemyIds: [], unitIds: [], error: this.skillError(instanceId) };
    if (result.error) return result;
    const candidates = skill.side === 'enemy' ? this.battle.enemies.filter(enemy => enemy.hp > 0) : this.battle.units.filter(unit => unit.hp > 0);
    let ids: number[] = [];
    if (skill.scope === 'single') {
      if (!target || target.kind !== skill.side) result.error = skill.side === 'enemy' ? '적 한 개체를 지정해 주세요.' : '아군 한 개체를 지정해 주세요.';
      else {
        const actor = candidates.find(actor => actor.id === target.id);
        if (actor) { ids = [actor.id]; result.point = { x: actor.x, y: actor.y }; }
        else result.error = '대상이 사라졌거나 올바르지 않습니다.';
      }
    } else if (skill.scope === 'area') {
      if (!target || target.kind !== 'point' || !Number.isInteger(target.x) || !Number.isInteger(target.y)
        || !this.battle.stage.tiles[target.y]?.[target.x] || this.battle.stage.tiles[target.y]?.[target.x] === ' ') result.error = '맵에서 범위 중심 타일을 지정해 주세요.';
      else { result.point = { x: target.x, y: target.y }; ids = candidates.filter(actor => Math.hypot(actor.x - target.x, actor.y - target.y) <= skill.radius).map(actor => actor.id); }
    } else ids = candidates.map(actor => actor.id);
    if (!result.error && ids.length === 0) result.error = '효과를 받을 대상이 없습니다.';
    if (skill.side === 'enemy') result.enemyIds = ids; else result.unitIds = ids;
    return result;
  }
  castSkill(instanceId: string, target?: SkillTarget): string | null {
    const preview = this.previewSkill(instanceId, target);
    if (!preview) return '손패에 없는 카드입니다.';
    if (preview.error) return preview.error;
    // 검증 이후에만 PP와 카드를 소비합니다. 대상 선택/취소 자체는 상태를 바꾸지 않습니다.
    const { skill } = preview;
    this.pp -= skill.ppCost;
    if (skill.effect === 'damage') this.battle.damageEnemies(preview.enemyIds, skill.power);
    else this.battle.buffUnits(preview.unitIds, skill.id, skill.power, skill.duration);
    this.cards.consume(instanceId, 'grave');
    return null;
  }
}
