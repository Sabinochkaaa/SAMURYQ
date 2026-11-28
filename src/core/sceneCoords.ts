import type { Dims, Placement } from './types';
import { round } from './pack';

// Перевод из координат ядра в 3D-сцену Lé.codes.
// Ядро: сантиметры, x — длина, y — ширина от дальней стенки, z — вверх, позиция = угол объекта.
// Сцена Lé.codes: ≈ метры, Y вверх, вперёд (от камеры) = −Z; Mesh.box({ size, position }) — по центру.
// Контейнер ставим дном на y = 0 и по центру по X и Z; дальняя стенка — на −Z.

export type Vec3Tuple = [number, number, number];

export interface SceneBox {
  position: Vec3Tuple; // центр объекта, метры
  size: Vec3Tuple; // полные длины рёбер [X, Y, Z], метры
}

const CM = 0.01;

/**
 * Одна размещённая единица → центр и размер для Mesh.box / InstancedMesh.setAt.
 * @param container пространство, в котором считали укладку (внутренние размеры короба, площадка паллеты)
 * @param liftCm на сколько поднять снизу (например, высота самой паллеты)
 * @param scale см → единицы сцены, по умолчанию 0.01 (метры)
 */
export function placementToScene(p: Placement, container: Dims, liftCm = 0, scale = CM): SceneBox {
  return {
    position: [
      round((p.x + p.size.l / 2 - container.l / 2) * scale, 4),
      round((p.z + p.size.h / 2 + liftCm) * scale, 4),
      round((p.y + p.size.w / 2 - container.w / 2) * scale, 4),
    ],
    size: [round(p.size.l * scale, 4), round(p.size.h * scale, 4), round(p.size.w * scale, 4)],
  };
}

/** Сам контейнер (короб или груз на паллете) — та же система координат. */
export function containerToScene(container: Dims, liftCm = 0, scale = CM): SceneBox {
  return {
    position: [0, round((container.h / 2 + liftCm) * scale, 4), 0],
    size: [round(container.l * scale, 4), round(container.h * scale, 4), round(container.w * scale, 4)],
  };
}
