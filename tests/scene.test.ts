import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placementToScene, containerToScene, packIdentical } from '../src/core/index';

const box = { l: 60, w: 40, h: 40 };

test('контейнер: дно на y = 0, центр по X и Z, метры', () => {
  assert.deepEqual(containerToScene(box), { position: [0, 0.2, 0], size: [0.6, 0.4, 0.4] });
  assert.deepEqual(containerToScene(box, 15).position, [0, 0.35, 0]); // поднят на высоту паллеты
});

test('первая единица: левый дальний нижний угол контейнера', () => {
  const s = placementToScene({ x: 0, y: 0, z: 0, size: { l: 10, w: 10, h: 12 }, order: 0, layer: 0 }, box);
  assert.deepEqual(s.size, [0.1, 0.12, 0.1]); // [X, Y(высота), Z]
  assert.deepEqual(s.position, [-0.25, 0.06, -0.15]); // слева, на дне, у дальней стенки (−Z)
});

test('все единицы укладки лежат внутри контейнера в сцене', () => {
  const r = packIdentical({ l: 20, w: 15, h: 10 }, box, { upright: false, unitWeight: 0, maxWeight: Infinity });
  const c = containerToScene(box);
  for (const p of r.placements) {
    const s = placementToScene(p, box);
    for (let i = 0; i < 3; i++) {
      const lo = s.position[i] - s.size[i] / 2;
      const hi = s.position[i] + s.size[i] / 2;
      assert.ok(lo >= c.position[i] - c.size[i] / 2 - 1e-9, `ось ${i}: ${lo}`);
      assert.ok(hi <= c.position[i] + c.size[i] / 2 + 1e-9, `ось ${i}: ${hi}`);
    }
  }
});
