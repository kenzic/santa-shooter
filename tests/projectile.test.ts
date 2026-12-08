import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { World } from '../src/core/World';
import type { OBB } from '../src/core/Collision';

// World.projectileHit only reads the boss, the entities and fx, so a stand-in world is enough
interface FakeEntity {
  name: string;
  alive: boolean;
  shootable: boolean;
  team: string;
  radius: number;
  pos: THREE.Vector3;
  boxes: OBB[];
  hit(): void;
}

function setup(boss: { contact: number | null } | null = null) {
  const log: string[] = [];
  const entity = (name: string, o: { z: number; radius?: number; boxes?: OBB[] }): FakeEntity => ({
    name,
    alive: true,
    shootable: true,
    team: 'enemy',
    radius: o.radius ?? 0,
    pos: new THREE.Vector3(0, 0, o.z),
    boxes: o.boxes ?? [],
    hit: () => log.push(`hit ${name}`),
  });
  const world = {
    entities: [] as FakeEntity[],
    fx: { sparks: (p: THREE.Vector3) => log.push(`sparks z=${p.z.toFixed(1)}`) },
    boss: boss && {
      projectileContact: () => boss.contact,
      projectileHit: () => (log.push('hit boss'), true),
    },
  };
  // a bolt flying 20 units along +z in one step
  const shoot = () =>
    World.prototype.projectileHit.call(
      world as unknown as World, new THREE.Vector3(0, 0, -10), new THREE.Vector3(0, 0, 10), 0.5, 1, 'bolt',
    );
  return { world, entity, shoot, log };
}

const wall = (z: number): OBB => ({ cx: 0, cy: 0, cz: z, hx: 5, hy: 5, hz: 0.5, yaw: 0 });

describe('projectileHit', () => {
  it('lets a wall shield an enemy behind it, whatever order they were spawned in', () => {
    for (const order of [0, 1]) {
      const { world, entity, shoot, log } = setup();
      const pair = [entity('enemy', { z: 6, radius: 2 }), entity('wall', { z: 0, boxes: [wall(0)] })];
      world.entities = order ? pair.reverse() : pair;
      expect(shoot()).toBe(true);
      // the wall's near face, grown by the bolt radius: z = -0.5 - 0.5
      expect(log).toEqual(['sparks z=-1.0']);
    }
  });

  it('hits the nearer of two enemies', () => {
    const { world, entity, shoot, log } = setup();
    world.entities = [entity('far', { z: 6, radius: 2 }), entity('near', { z: -4, radius: 2 })];
    shoot();
    expect(log).toEqual(['hit near']);
  });

  it("still damages a target whose own hull box sits in front of its hit sphere", () => {
    const { world, entity, shoot, log } = setup();
    world.entities = [entity('ship', { z: 2, radius: 1, boxes: [wall(-3)] })];
    shoot();
    expect(log).toEqual(['hit ship']);
  });

  it('puts the boss in the same ordering as everything else', () => {
    {
      // boss touched 60% of the way along, an enemy at 30%: the enemy takes it
      const { world, entity, shoot, log } = setup({ contact: 0.6 });
      world.entities = [entity('minion', { z: -2, radius: 2 })];
      shoot();
      expect(log).toEqual(['hit minion']);
    }
    {
      const { world, entity, shoot, log } = setup({ contact: 0.1 });
      world.entities = [entity('minion', { z: -2, radius: 2 })];
      shoot();
      expect(log).toEqual(['hit boss']);
    }
  });

  it('misses cleanly', () => {
    const { world, entity, shoot, log } = setup({ contact: null });
    world.entities = [entity('aside', { z: 0, radius: 2 }), entity('dead', { z: 0, radius: 2 })];
    world.entities[0].pos.x = 10;
    world.entities[1].alive = false;
    expect(shoot()).toBe(false);
    expect(log).toEqual([]);
  });
});
