import type { Direction, Point } from '../core/battle.js';

export type CardAction = 'skill' | 'recover' | 'deploy';
export interface DropBounds { left: number; top: number; right: number; bottom: number }
/** 화면에 실제 표시된 드롭 영역으로 판정합니다. 카드에서의 이동 방향/거리로 추측하지 않습니다. */
export function cardActionAtPoint(x: number, y: number, regions: readonly { action: CardAction; bounds: DropBounds }[], excluded: readonly DropBounds[] = []): CardAction | null {
  const contains = (bounds: DropBounds): boolean => x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
  if (!Number.isFinite(x) || !Number.isFinite(y) || excluded.some(contains)) return null;
  return regions.find(region => contains(region.bounds))?.action ?? null;
}

export interface PlacementIntent { pokemonId: string; tile: Point; direction: Direction }

/** 예약은 실제 전투 유닛이 아닙니다. 방향 확정 전에는 코스트/배치 수를 변경하지 않습니다. */
export class PlacementState {
  phase: 'idle' | 'dragging' | 'direction' = 'idle';
  // 기존 필드 이름을 유지하되, 실제 값은 종 ID가 아닌 선택한 손패 인스턴스 ID입니다.
  pokemonId: string | null = null;
  tile: Point | null = null;
  direction: Direction | null = null;

  get active(): boolean { return this.phase !== 'idle'; }

  begin(pokemonId: string): void {
    this.cancel();
    this.pokemonId = pokemonId;
    this.phase = 'dragging';
  }

  move(tile: Point | null): void {
    if (this.phase === 'dragging') this.tile = tile ? { ...tile } : null;
  }

  reserve(): boolean {
    if (this.phase !== 'dragging' || !this.tile) return false;
    this.phase = 'direction';
    this.direction = null;
    return true;
  }

  aim(dx: number, dy: number): void {
    if (this.phase !== 'direction') return;
    // CSS 픽셀 기준 데드존: 손떨림이나 중앙 탭만으로 배치가 확정되는 것을 막습니다.
    this.direction = Math.hypot(dx, dy) < 22 ? null
      : Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : (dy >= 0 ? 'south' : 'north');
  }

  intent(): PlacementIntent | null {
    if (this.phase !== 'direction' || !this.pokemonId || !this.tile || !this.direction) return null;
    return { pokemonId: this.pokemonId, tile: { ...this.tile }, direction: this.direction };
  }

  cancel(): void {
    this.phase = 'idle'; this.pokemonId = null; this.tile = null; this.direction = null;
  }
}
