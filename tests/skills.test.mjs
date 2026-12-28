import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BattleSession } from '../.test-build/core/battle-session.js';
import { createPrototypeCollection, createSampleDeck } from '../.test-build/core/deck.js';
import { pokemonUnits } from '../.test-build/core/pokemon-units.js';
import { pokemonCards } from '../.test-build/core/pokemon-cards.js';
import { getCardSkill, skills } from '../.test-build/core/skills.js';
import { cardActionAtPoint } from '../.test-build/ui/placement-state.js';
const stage = JSON.parse(readFileSync(new URL('../src/data/stage.json',import.meta.url),'utf8'));
const owned = createPrototypeCollection();
function sessionFor(firstIds=['pokemon-025','pokemon-001','pokemon-004','pokemon-007','pokemon-150']) {
  const ids=[...firstIds];
  for(const card of pokemonCards) for(let count=0;count<3 && ids.length<40;count++) {
    if(ids.filter(id=>id===card.id).length<3) ids.push(card.id);
  }
  return new BattleSession(stage,pokemonUnits,{id:'test',name:'test',cardIds:ids},owned,()=>0.999999);
}
function cardFor(session,cardId) { const card=session.cards.hand.find(card=>card?.cardId===cardId); assert.ok(card,`손패 누락 ${cardId}`); return card; }
function charge(session,count=5,keep=[]) {
  for(let i=0;i<count;i++) {
    const card=session.cards.hand.find(card=>card&&!keep.includes(card.instanceId)); assert.ok(card);
    assert.equal(session.recoverPP(card.instanceId),null);
  }
}
function enemy(session,id,x,y,hp=1000) { session.battle.enemies.push({id,x,y,hp,cooldown:0,progress:1}); }

test('151종 모두 유효한 임시 기술에 연결되고 여섯 범위/대상 조합을 제공한다',()=>{
  assert.equal(skills.length,6);
  for(const card of pokemonCards) { const skill=getCardSkill(card.id); assert.ok(skill.ppCost>=1&&skill.ppCost<=5); }
  assert.deepEqual(new Set(skills.map(skill=>`${skill.side}:${skill.scope}`)),new Set(['enemy:single','enemy:area','enemy:all','ally:single','ally:area','ally:all']));
});
test('PP는 0에서 시작해 자동 회복하지 않고 카드당 1, 최대 5까지 수동 회복한다',()=>{
  const session=sessionFor(); session.battle.start(); session.step(1);
  assert.equal(session.pp,0); const cost=session.battle.cost;
  charge(session,6); assert.equal(session.pp,5); assert.equal(session.maxPP,5);
  assert.equal(session.cards.used,6); assert.equal(session.cards.graveyard.length,6);
  assert.equal(session.cards.remaining,25); assert.equal(session.battle.cost,cost);
});
test('PP 부족/대상 누락/잘못된 진영은 카드와 PP를 소모하지 않는다',()=>{
  const session=sessionFor(); const card=cardFor(session,'pokemon-025');
  enemy(session,999,2,2);
  assert.ok(session.castSkill(card.instanceId,{kind:'enemy',id:999}));
  charge(session,2,[card.instanceId]); const remaining=session.cards.remaining;
  for(const target of [undefined,{kind:'ally',id:999},{kind:'enemy',id:12345},{kind:'point',x:2,y:2}]) {
    assert.ok(session.castSkill(card.instanceId,target)); assert.equal(session.pp,2); assert.equal(session.cards.remaining,remaining);
  }
  assert.equal(session.battle.enemies[0].hp,1000); assert.ok(session.cards.find(card.instanceId));
});
test('단일기는 선택한 적 하나만 피해를 주며 확정/사용/드로우가 한 번만 발생한다',()=>{
  const session=sessionFor(); const card=cardFor(session,'pokemon-025');
  charge(session,2,[card.instanceId]); enemy(session,999,2,2); enemy(session,1000,3,2);
  const remaining=session.cards.remaining;
  assert.equal(session.castSkill(card.instanceId,{kind:'enemy',id:999}),null);
  assert.equal(session.battle.enemies[0].hp,760); assert.equal(session.battle.enemies[1].hp,1000);
  assert.equal(session.pp,1); assert.equal(session.cards.remaining,remaining-1);
  assert.ok(session.cards.graveyard.some(discard=>discard.instanceId===card.instanceId));
  assert.ok(session.castSkill(card.instanceId,{kind:'enemy',id:999})); assert.equal(session.pp,1);
});
test('범위기는 중심 타일 지정이 필요하고 반경 안의 적만 공격한다',()=>{
  const session=sessionFor(); const card=cardFor(session,'pokemon-004'); charge(session,2,[card.instanceId]);
  enemy(session,999,2,2); enemy(session,1000,3,2); enemy(session,1001,5,2);
  assert.ok(session.castSkill(card.instanceId));
  assert.ok(session.castSkill(card.instanceId,{kind:'point',x:-1,y:2}));
  assert.ok(session.castSkill(card.instanceId,{kind:'point',x:10,y:0})); // 빈 타일
  assert.equal(session.pp,2);
  const preview=session.previewSkill(card.instanceId,{kind:'point',x:2,y:2});
  assert.deepEqual(preview.enemyIds,[999,1000]);
  assert.equal(session.castSkill(card.instanceId,{kind:'point',x:2,y:2}),null);
  assert.deepEqual(session.battle.enemies.map(enemy=>enemy.hp),[820,820,1000]);
});
test('전체 기술은 모든 적에 적용하고 기술 처치로 즉시 승리 정산한다',()=>{
  const session=sessionFor(); const card=cardFor(session,'pokemon-150'); charge(session,3,[card.instanceId]);
  enemy(session,999,2,2,100); enemy(session,1000,8,4,100);
  session.battle.spawned=stage.enemy.count; session.battle.status='running';
  assert.equal(session.castSkill(card.instanceId),null);
  assert.equal(session.battle.defeated,2); assert.equal(session.battle.enemies.length,0);
  assert.equal(session.battle.status,'won'); assert.equal(session.pp,0);
  session.step(1); assert.equal(session.battle.defeated,2);
});
test('아군 버프는 지정 대상에만 적용하고 같은 기술은 중첩 대신 지속시간을 갱신한다',()=>{
  const session=sessionFor(['pokemon-001','pokemon-001','pokemon-025','pokemon-007']);
  const first=session.cards.hand[0]; const second=session.cards.hand[1];
  charge(session,5,[first.instanceId,second.instanceId]);
  assert.equal(session.battle.deploy('pikachu',2,1,'south'),null);
  assert.equal(session.battle.deploy('squirtle',4,2,'west'),null);
  const ally=session.battle.units[0]; const other=session.battle.units[1];
  assert.equal(session.castSkill(first.instanceId,{kind:'ally',id:ally.id}),null);
  assert.equal(ally.attackBuffs[0].amount,50); assert.equal(other.attackBuffs.length,0);
  session.battle.start(); session.step(1);
  assert.equal(ally.attackBuffs[0].remaining,9);
  assert.equal(session.castSkill(second.instanceId,{kind:'ally',id:ally.id}),null);
  assert.equal(ally.attackBuffs.length,1); assert.equal(ally.attackBuffs[0].remaining,10);
  for(let tick=0;tick<330;tick++) session.step(1/30);
  assert.equal(ally.attackBuffs.length,0);
});
test('범위 버프/전체 버프는 선택 범위와 진영을 지킨다',()=>{
  const session=sessionFor(['pokemon-002','pokemon-007']);
  const area=cardFor(session,'pokemon-002'); const all=cardFor(session,'pokemon-007'); charge(session,5,[area.instanceId,all.instanceId]);
  session.battle.cost=99;
  session.battle.deploy('pikachu',2,1,'south'); session.battle.deploy('squirtle',6,4,'west');
  const [near,far]=session.battle.units;
  assert.equal(session.castSkill(area.instanceId,{kind:'point',x:2,y:1}),null);
  assert.equal(near.attackBuffs.length,1); assert.equal(far.attackBuffs.length,0);
  assert.equal(session.castSkill(all.instanceId),null);
  assert.equal(near.attackBuffs.length,2); assert.equal(far.attackBuffs.length,1);
});
test('배치 카드는 필드에 머물고 철수/사망 시 한 번만 묘지로 이동한다',()=>{
  const session=sessionFor(['pokemon-025','pokemon-025']); const card=cardFor(session,'pokemon-025');
  assert.equal(session.deployCard(card.instanceId,2,1,'south'),null);
  assert.equal(session.cards.fieldCards.length,1); assert.equal(session.cards.graveyard.length,0);
  const id=session.battle.units[0].id; session.retreat(id); session.retreat(id);
  assert.equal(session.cards.fieldCards.length,0); assert.equal(session.cards.graveyard.length,1);
  const another=cardFor(session,'pokemon-025'); session.battle.cost=99;
  session.deployCard(another.instanceId,2,1,'south'); session.battle.units[0].hp=0;
  session.battle.start(); session.step(1/30); session.step(1/30);
  assert.equal(session.cards.fieldCards.length,0); assert.equal(session.cards.graveyard.length,2);
});
test('재셔플 중 필드 카드는 제외하고 새 드로우 토큰과 40장 보존을 유지한다',()=>{
  const session=new BattleSession(stage,pokemonUnits,createSampleDeck(),owned,()=>0.999999);
  const card=session.cards.hand[0]; session.deployCard(card.instanceId,2,1,'south');
  for(let i=0;i<100;i++) {
    const use=session.cards.hand.find(Boolean); assert.equal(session.recoverPP(use.instanceId),null);
    assert.equal(session.cards.fieldCards.length,1);
    const zones=[...session.cards.hand.filter(Boolean),...session.cards.graveyard,...session.cards.fieldCards];
    assert.equal(new Set(zones.map(card=>card.instanceId)).size,zones.length);
    assert.equal(zones.length+session.cards.remaining,40);
  }
  assert.ok(session.cards.reshuffles>=3); assert.ok(!session.cards.find(card.instanceId));
});
test('동작 선택은 이동 방향이 아닌 실제 좌측/상단/우측 드롭 영역으로 판정한다',()=>{
  const regions=[
    {action:'skill',bounds:{left:10,top:40,right:90,bottom:190}},
    {action:'recover',bounds:{left:105,top:10,right:195,bottom:100}},
    {action:'deploy',bounds:{left:210,top:40,right:290,bottom:190}},
  ];
  assert.equal(cardActionAtPoint(50,100,regions),'skill');
  assert.equal(cardActionAtPoint(150,50,regions),'recover');
  assert.equal(cardActionAtPoint(250,100,regions),'deploy');
  assert.equal(cardActionAtPoint(150,160,regions),null);
  assert.equal(cardActionAtPoint(50,250,regions),null);
  assert.equal(cardActionAtPoint(250,100,regions,[{left:230,top:80,right:270,bottom:120}]),null);
});
test('리사이즈/전체화면 후 바뀐 영역과 최종 드롭 위치를 사용한다',()=>{
  const before=[{action:'skill',bounds:{left:10,top:40,right:90,bottom:190}}];
  const after=[{action:'skill',bounds:{left:110,top:140,right:190,bottom:290}}];
  assert.equal(cardActionAtPoint(50,100,before),'skill');
  assert.equal(cardActionAtPoint(50,100,after),null);
  assert.equal(cardActionAtPoint(150,200,after),'skill');
  assert.equal(cardActionAtPoint(NaN,200,after),null);
});
test('종료된 전투에서 PP 회복과 기술은 모두 상태를 보존한다',()=>{
  const session=sessionFor(); const card=session.cards.hand[0]; session.battle.status='lost';
  assert.ok(session.recoverPP(card.instanceId)); assert.ok(session.castSkill(card.instanceId));
  assert.equal(session.pp,0); assert.equal(session.cards.used,0);
});
test('배치 코스트가 없거나 같은 종이 필드에 있어도 손패의 기술을 사용할 수 있다',()=>{
  const session=sessionFor(['pokemon-025','pokemon-025']); const first=session.cards.hand[0]; const second=session.cards.hand[1];
  charge(session,1,[first.instanceId,second.instanceId]);
  assert.equal(session.deployCard(first.instanceId,2,1,'south'),null); session.battle.cost=0;
  enemy(session,999,2,2);
  assert.equal(session.castSkill(second.instanceId,{kind:'enemy',id:999}),null);
  assert.equal(session.cards.fieldCards.length,1); assert.equal(session.pp,0); assert.equal(session.battle.cost,0);
});
test('공격 버프는 원본 능력치를 바꾸지 않고 실제 일반 공격 피해를 증가시킨다',()=>{
  const session=sessionFor(['pokemon-001','pokemon-025']); const buff=cardFor(session,'pokemon-001');
  charge(session,1,[buff.instanceId]); session.battle.deploy('pikachu',2,1,'south');
  const ally=session.battle.units[0]; const base=ally.pokemon.attack;
  session.castSkill(buff.instanceId,{kind:'ally',id:ally.id}); enemy(session,999,2,2);
  session.battle.start(); session.step(1/30);
  assert.equal(session.battle.enemies.find(actor=>actor.id===999).hp,1000-base-50);
  assert.equal(ally.pokemon.attack,base);
});
test('미리보기 뒤 대상이 사라지거나 범위가 비면 PP와 카드를 보존한다',()=>{
  const session=sessionFor(); const single=cardFor(session,'pokemon-025'); const area=cardFor(session,'pokemon-004');
  charge(session,3,[single.instanceId,area.instanceId]); enemy(session,999,2,2);
  assert.equal(session.previewSkill(single.instanceId,{kind:'enemy',id:999}).error,null);
  session.battle.enemies=[];
  const before=session.cards.used;
  assert.ok(session.castSkill(single.instanceId,{kind:'enemy',id:999}));
  assert.ok(session.castSkill(area.instanceId,{kind:'point',x:2,y:2}));
  assert.equal(session.pp,3); assert.equal(session.cards.used,before);
  assert.ok(session.cards.find(single.instanceId)); assert.ok(session.cards.find(area.instanceId));
});
