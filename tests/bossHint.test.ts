import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Boss } from '../src/bosses/Boss';
import type { World } from '../src/core/World';
import type { DamageSource } from '../src/entities/Entity';

// phase 0: a gun bolts can destroy; phase 1: a mouth only presents can hurt
class TestBoss extends Boss {
  constructor() {
    super('Test', [
      { id: 'gun', hp: 10, phase: 0 },
      { id: 'mouth', hp: 30, phase: 1 },
    ]);
    this.addPart('gun', new THREE.Object3D(), 2);
    this.addPart('mouth', new THREE.Object3D(), 2, true);
    this.railLocked = false;
    this.state = 'fight';
  }
  protected behave() {}
}

function setup(device: 'keyboard' | 'touch' = 'keyboard') {
  const said: string[] = [];
  let flashes = 0;
  const w = {
    input: { lastDevice: device },
    radio: { say: (_who: string, text: string) => said.push(text) },
    hud: { flashBombs: () => flashes++ },
    fx: { sparks() {}, explosion() {}, confetti() {}, shake() {}, hitStop: 0 },
    sfx: { play() {} },
    addScore() {},
  } as unknown as World;
  const boss = new TestBoss();
  // straight through both parts, which sit at the origin
  const shoot = (n = 1, dmg = 1, src: DamageSource = 'bolt') => {
    for (let i = 0; i < n; i++) boss.projectileHit(new THREE.Vector3(0, 0, -5), new THREE.Vector3(0, 0, 5), 0.5, dmg, src, w);
  };
  const wait = (s: number) => {
    for (let t = 0; t < s; t += 0.5) boss.update(0.5, w);
  };
  return { boss, said, flashes: () => flashes, shoot, wait };
}

describe('presents-only phase reminder', () => {
  it('stays quiet while bolts still do damage', () => {
    const { boss, said, shoot } = setup();
    expect(boss.presentPhase()).toBe(false);
    shoot(9);
    expect(said).toEqual([]);
  });

  it('reminds a player who keeps shooting once only presents can hurt the boss', () => {
    const { boss, said, flashes, shoot, wait } = setup();
    shoot(1, 99); // the gun goes, the mouth phase starts
    expect(boss.presentPhase()).toBe(true);
    // the phase announces itself, so no reminder straight away
    shoot(10);
    expect(said).toEqual([]);
    wait(8);
    shoot(5);
    expect(said).toEqual([]);
    shoot(1);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('press K');
    expect(flashes()).toBe(1);
    // not again for a while, however much they shoot
    shoot(30);
    expect(said).toHaveLength(1);
    wait(12);
    shoot(6);
    expect(said).toHaveLength(2);
  });

  it('names the touch button on a touch device', () => {
    const { said, shoot, wait } = setup('touch');
    shoot(1, 99);
    wait(8);
    shoot(6);
    expect(said[0]).toContain('tap 🎁');
  });

  it('ignores reflected shots, which the player did not aim', () => {
    const { boss, said, shoot, wait } = setup();
    shoot(1, 99);
    wait(8);
    boss.parts[1].open = () => false; // closed mouth: reflected shots bounce too
    shoot(10, 1, 'reflect');
    expect(said).toEqual([]);
  });
});
