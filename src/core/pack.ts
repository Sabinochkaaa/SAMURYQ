import type { Dims, PackResult, Placement } from './types.ts';

const EPS = 1e-9;

export function volume(d: Dims): number {
  return d.l * d.w * d.h;
}

/**
 * Положения предмета: все 6 перестановок осей или только 2 (поворот вокруг вертикали),
 * если предмет нельзя класть боком. Дубликаты (у кубика и т. п.) убираются.
 */
export function orientations(d: Dims, upright: boolean): Dims[] {
  const all: Dims[] = upright
    ? [
        { l: d.l, w: d.w, h: d.h },
        { l: d.w, w: d.l, h: d.h },
      ]
    : [
        { l: d.l, w: d.w, h: d.h },
        { l: d.w, w: d.l, h: d.h },
        { l: d.l, w: d.h, h: d.w },
        { l: d.h, w: d.l, h: d.w },
        { l: d.w, w: d.h, h: d.l },
        { l: d.h, w: d.w, h: d.l },
      ];
  const seen = new Set<string>();
  return all.filter((o) => {
    const key = `${o.l}|${o.w}|${o.h}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface PackOptions {
  upright: boolean; // только дном вниз
  unitWeight: number; // вес одного предмета, кг
  maxWeight: number; // лимит веса содержимого, кг (Infinity — без лимита)
  withPlacements?: boolean; // по умолчанию true
}

/**
 * Укладка одинаковых прямоугольных предметов в прямоугольное пространство сеткой.
 * Перебираем положения, берём то, где помещается больше всего.
 * При равенстве — положение с меньшим числом слоёв (устойчивее), затем первое в списке.
 */
export function packIdentical(item: Dims, space: Dims, opts: PackOptions): PackResult {
  let best: { o: Dims; nx: number; ny: number; nz: number; n: number } | null = null;

  for (const o of orientations(item, opts.upright)) {
    const nx = Math.floor(space.l / o.l + EPS);
    const ny = Math.floor(space.w / o.w + EPS);
    const nz = Math.floor(space.h / o.h + EPS);
    const n = nx * ny * nz;
    if (n === 0) continue;
    if (!best || n > best.n || (n === best.n && nz < best.nz)) {
      best = { o, nx, ny, nz, n };
    }
  }

  if (!best) {
    return {
      count: 0,
      orientation: null,
      grid: { nx: 0, ny: 0, nz: 0 },
      fillPercent: 0,
      limitedBy: 'none',
      placements: [],
    };
  }

  const byWeight =
    opts.unitWeight > 0 && Number.isFinite(opts.maxWeight)
      ? Math.floor(opts.maxWeight / opts.unitWeight + EPS)
      : Infinity;
  const count = Math.min(best.n, byWeight);
  const limitedBy = byWeight < best.n ? 'weight' : 'space';

  const placements: Placement[] = [];
  if (opts.withPlacements !== false) {
    // Заполняем снизу вверх, внутри слоя — от дальней стенки (y) и слева направо (x).
    let order = 0;
    outer: for (let iz = 0; iz < best.nz; iz++) {
      for (let iy = 0; iy < best.ny; iy++) {
        for (let ix = 0; ix < best.nx; ix++) {
          if (order >= count) break outer;
          placements.push({
            x: round(ix * best.o.l),
            y: round(iy * best.o.w),
            z: round(iz * best.o.h),
            size: { ...best.o },
            order,
            layer: iz,
          });
          order++;
        }
      }
    }
  }

  const fillPercent = round((100 * count * volume(item)) / volume(space), 1);

  return {
    count,
    orientation: { ...best.o },
    grid: { nx: best.nx, ny: best.ny, nz: best.nz },
    fillPercent,
    limitedBy: count === 0 ? 'weight' : limitedBy,
    placements,
  };
}

export function round(x: number, digits = 2): number {
  const k = 10 ** digits;
  return Math.round(x * k) / k;
}
