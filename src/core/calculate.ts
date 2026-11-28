import type {
  Advice,
  CalcInput,
  CalcResult,
  CalcWarning,
  Container,
  Dims,
  PackResult,
} from './types';
import { packIdentical, round } from './pack';
import { currencySymbol, liters, unitLogistics } from './tariff';
import { fmt } from './format';

type Core = Omit<CalcResult, 'advice'>;

/** Главная функция: товар → короб → паллета → деньги → советы. Чистая, без сети. */
export function calculate(input: CalcInput): CalcResult {
  validateInput(input);
  const base = evaluate(input.product.dims, input.box, input, true);
  return { ...base, advice: findAdvice(input, base) };
}

function evaluate(dims: Dims, box: Container, input: CalcInput, withPlacements: boolean): Core {
  const { product, pallet, tariff } = input;
  const warnings: CalcWarning[] = [];
  const upright = product.fragile || !product.canLieOnSide;

  const inBox = packIdentical(dims, box.inner, {
    upright,
    unitWeight: product.weight,
    maxWeight: box.maxWeight,
    withPlacements,
  });
  const perBox = inBox.count;

  const unitLiters = liters(dims);
  const perUnit = unitLogistics(dims, product.weight, tariff);
  const logisticsTotal = round(perUnit * product.quantity);

  if (perBox === 0) {
    warnings.push(
      inBox.orientation === null
        ? { code: 'item_too_big_for_box', message: `Товар не помещается в «${box.name}».` }
        : {
            code: 'box_overweight_single_item',
            message: `Одна единица тяжелее лимита «${box.name}» (${fmt(box.maxWeight)} кг).`,
          },
    );
    return {
      inBox,
      onPallet: emptyPack(),
      inTruck: emptyPack(),
      boxesTotal: 0,
      lastBoxCount: 0,
      palletsTotal: 0,
      palletHeight: 0,
      trucksTotal: 0,
      unitLiters,
      logisticsPerUnit: perUnit,
      logisticsTotal,
      boxDeliveryTotal: 0,
      costTotal: logisticsTotal,
      warnings,
    };
  }

  const boxesTotal = Math.ceil(product.quantity / perBox);
  const lastBoxCount = product.quantity - (boxesTotal - 1) * perBox;

  const boxWeight = perBox * product.weight;
  const onPallet = packIdentical(
    box.outer,
    { l: pallet.base.l, w: pallet.base.w, h: pallet.maxHeight - pallet.base.h },
    { upright: true, unitWeight: boxWeight, maxWeight: pallet.maxWeight, withPlacements },
  );
  let palletsTotal = 0;
  if (onPallet.count === 0) {
    warnings.push(
      onPallet.orientation === null
        ? { code: 'box_too_big_for_pallet', message: `«${box.name}» не помещается на паллету.` }
        : {
            code: 'pallet_overweight_single_box',
            message: `Полный короб тяжелее лимита паллеты (${fmt(pallet.maxWeight)} кг).`,
          },
    );
  } else {
    palletsTotal = Math.ceil(boxesTotal / onPallet.count);
  }

  // Машина: загруженные паллеты в кузов, в один ярус (паллеты друг на друга не ставим).
  let inTruck = emptyPack();
  let trucksTotal = 0;
  let palletHeight = 0;
  if (palletsTotal > 0 && onPallet.orientation) {
    const boxesOnFull = Math.min(onPallet.count, boxesTotal);
    const perLayer = Math.max(1, onPallet.grid.nx * onPallet.grid.ny);
    palletHeight = round(pallet.base.h + Math.ceil(boxesOnFull / perLayer) * onPallet.orientation.h, 1);
    const truck = input.truck;
    if (truck) {
      const loadedWeight = boxesOnFull * boxWeight + (pallet.ownWeight ?? 0);
      const fitsHeight = palletHeight <= truck.inner.h + 1e-9;
      inTruck = packIdentical(
        { l: pallet.base.l, w: pallet.base.w, h: palletHeight },
        { l: truck.inner.l, w: truck.inner.w, h: fitsHeight ? palletHeight : truck.inner.h },
        { upright: true, unitWeight: loadedWeight, maxWeight: truck.maxWeight, withPlacements },
      );
      if (inTruck.count === 0) {
        warnings.push(
          inTruck.orientation === null
            ? { code: 'pallet_too_big_for_truck', message: `Паллета не помещается в «${truck.name}».` }
            : {
                code: 'truck_overweight_single_pallet',
                message: `Полная паллета тяжелее грузоподъёмности «${truck.name}».`,
              },
        );
      } else {
        trucksTotal = Math.ceil(palletsTotal / inTruck.count);
        inTruck.placements = inTruck.placements.slice(0, palletsTotal);
      }
    }
  }

  // Для 3D показываем реальное количество: не больше товара в поставке
  // и не больше коробов в поставке (на первой паллете).
  inBox.placements = inBox.placements.slice(0, product.quantity);
  onPallet.placements = onPallet.placements.slice(0, boxesTotal);

  const boxDeliveryTotal = round(tariff.perBox * boxesTotal);
  return {
    inBox,
    onPallet,
    inTruck,
    boxesTotal,
    lastBoxCount,
    palletsTotal,
    palletHeight,
    trucksTotal,
    unitLiters,
    logisticsPerUnit: perUnit,
    logisticsTotal,
    boxDeliveryTotal,
    costTotal: round(logisticsTotal + boxDeliveryTotal),
    warnings,
  };
}

/** Варианты размера по оси: от d вниз до d − allowance с шагом 0,5 см. */
function shrinkSteps(d: number, allowance: number): number[] {
  const out: number[] = [];
  for (let k = 0; k * 0.5 <= allowance + 1e-9; k++) {
    const v = round(d - k * 0.5, 1);
    if (v >= 0.5) out.push(v);
  }
  return out;
}

const MAX_ADVICE = 3;

function findAdvice(input: CalcInput, base: Core): Advice[] {
  const orig = input.product.dims;
  const boxes = uniqueById([input.box, ...input.boxPresets]);
  const baseFits = base.inBox.count > 0;

  const candidates: Array<{ dims: Dims; box: Container; core: Core; shrink: number }> = [];
  for (const l of shrinkSteps(orig.l, input.shrinkAllowance)) {
    for (const w of shrinkSteps(orig.w, input.shrinkAllowance)) {
      for (const h of shrinkSteps(orig.h, input.shrinkAllowance)) {
        const dims = { l, w, h };
        const shrink = round(orig.l - l + orig.w - w + orig.h - h, 1);
        for (const box of boxes) {
          if (shrink === 0 && box.id === input.box.id) continue;
          if (!baseFits && shrink !== 0) continue; // сначала просто найти короб, куда влезает
          const core = evaluate(dims, box, input, false);
          if (core.inBox.count === 0) continue;
          candidates.push({ dims, box, core, shrink });
        }
      }
    }
  }

  const scored = candidates
    .map((c) => ({ ...c, saving: round(base.costTotal - c.core.costTotal) }))
    .filter((c) => !baseFits || c.saving > 0.005)
    .sort(
      (a, b) =>
        b.saving - a.saving ||
        a.shrink - b.shrink ||
        Number(b.box.id === input.box.id) - Number(a.box.id === input.box.id) ||
        b.core.inBox.count - a.core.inBox.count,
    );

  const picked: typeof scored = [];
  for (const c of scored) {
    // Не показываем вариант, который даёт ту же экономию в том же коробе, но требует большего ужатия.
    if (picked.some((p) => p.box.id === c.box.id && p.saving === c.saving)) continue;
    picked.push(c);
    if (picked.length === MAX_ADVICE) break;
  }

  return picked.map((c) => {
    const q = input.product.quantity;
    const advice: Omit<Advice, 'text'> = {
      newDims: c.dims,
      boxId: c.box.id,
      boxName: c.box.name,
      perBox: c.core.inBox.count,
      boxesTotal: c.core.boxesTotal,
      palletsTotal: c.core.palletsTotal,
      unitLiters: c.core.unitLiters,
      costTotal: c.core.costTotal,
      savingTotal: c.saving,
      savingPerUnit: round(c.saving / q),
    };
    return { ...advice, text: adviceTemplate(advice, input, base) };
  });
}

const AXIS_NAMES: Record<keyof Dims, string> = { l: 'длину', w: 'ширину', h: 'высоту' };

/** Шаблонный текст совета. Его же показываем, если ИИ недоступен или ошибся в цифрах. */
export function adviceTemplate(a: Omit<Advice, 'text'>, input: CalcInput, base: Core): string {
  const parts: string[] = [];
  const orig = input.product.dims;
  const shrinks = (['h', 'l', 'w'] as const)
    .filter((k) => a.newDims[k] !== orig[k])
    .map((k) => `${AXIS_NAMES[k]} на ${fmt(orig[k] - a.newDims[k], 1)} см (${fmt(orig[k], 1)} → ${fmt(a.newDims[k], 1)})`);
  if (shrinks.length) parts.push(`Уменьши ${joinRu(shrinks)}`);
  if (a.boxId !== input.box.id) parts.push(`${parts.length ? 'возьми' : 'Возьми'} «${a.boxName}»`);

  const effects: string[] = [];
  if (base.inBox.count > 0 && a.perBox !== base.inBox.count) {
    effects.push(`в короб влезет ${a.perBox} шт вместо ${base.inBox.count}`);
  } else if (base.inBox.count === 0) {
    effects.push(`в короб влезет ${a.perBox} шт`);
  }
  if (input.tariff.mode !== 'volumetric' && Math.ceil(a.unitLiters - 1e-9) !== Math.ceil(base.unitLiters - 1e-9)) {
    effects.push(`литраж ${fmt(a.unitLiters, 3)} л вместо ${fmt(base.unitLiters, 3)} л`);
  }

  let text = parts.join(' и ');
  if (effects.length) text += `: ${effects.join(', ')}`;
  if (a.savingTotal > 0) {
    const cur = currencySymbol(input.tariff.currency);
    text += `. Экономия ${fmt(a.savingTotal)} ${cur} на поставку (${fmt(a.savingPerUnit)} ${cur} за штуку).`;
  } else {
    text += '.';
  }
  return text;
}

/** «а», «а и б», «а, б и в». */
function joinRu(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} и ${items[items.length - 1]}`;
}

function uniqueById(list: Container[]): Container[] {
  const seen = new Set<string>();
  return list.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

function emptyPack(): PackResult {
  return {
    count: 0,
    orientation: null,
    grid: { nx: 0, ny: 0, nz: 0 },
    fillPercent: 0,
    limitedBy: 'none',
    placements: [],
  };
}

function validateInput(input: CalcInput): void {
  const p = input.product;
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  const dimsOk = (d: Dims) => positive(d.l) && positive(d.w) && positive(d.h);
  if (!dimsOk(p.dims)) throw new RangeError('product.dims: все размеры должны быть > 0');
  if (!positive(p.weight)) throw new RangeError('product.weight должен быть > 0');
  if (!Number.isInteger(p.quantity) || p.quantity < 1) {
    throw new RangeError('product.quantity должен быть целым ≥ 1');
  }
  if (!dimsOk(input.box.inner) || !dimsOk(input.box.outer)) throw new RangeError('box: размеры > 0');
  if (input.truck && !dimsOk(input.truck.inner)) throw new RangeError('truck: размеры > 0');
  if (input.pallet.maxHeight <= input.pallet.base.h) {
    throw new RangeError('pallet.maxHeight должен быть больше высоты паллеты');
  }
  if (!(input.shrinkAllowance >= 0)) throw new RangeError('shrinkAllowance ≥ 0');
}
