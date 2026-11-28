// Общие типы — единственный контракт между UI, 3D, ИИ и бэком.
// Менять только отдельным PR по согласованию всей команды.
// Единицы: размеры в см, вес в кг, деньги в ₽.

export interface Dims {
  l: number; // длина (ось x)
  w: number; // ширина (ось y)
  h: number; // высота (ось z, вверх)
}

export type EstimatedField = 'dims' | 'weight';

export interface Product {
  name: string;
  dims: Dims; // размеры упаковки одной единицы товара
  weight: number; // вес единицы в упаковке
  quantity: number; // штук в поставке
  fragile: boolean; // хрупкое: ставим только дном вниз
  canLieOnSide: boolean; // можно класть боком
  estimated: EstimatedField[]; // поля, которые ИИ оценил сам, а не взял из текста
}

/** Черновик товара после разбора текста: недостающие поля = null. */
export interface ProductDraft {
  name: string;
  dims: Dims | null;
  weight: number | null;
  quantity: number | null;
  fragile: boolean;
  canLieOnSide: boolean;
  estimated: EstimatedField[];
}

export interface Container {
  id: string;
  name: string;
  inner: Dims; // внутренние размеры — в них кладём товар
  outer: Dims; // внешние размеры — ими короб стоит на паллете
  maxWeight: number; // лимит веса короба с товаром
}

export interface Pallet {
  base: Dims; // base.l × base.w — площадка, base.h — высота самой паллеты
  maxHeight: number; // максимальная высота паллеты с грузом
  maxWeight: number; // максимальный вес груза на паллете
}

export interface Tariff {
  firstLiter: number; // ₽ за первый литр единицы товара
  extraLiter: number; // ₽ за каждый следующий литр
  perBox: number; // ₽ за доставку одного короба на склад (0, если не учитываем)
}

export interface CalcInput {
  product: Product;
  box: Container;
  boxPresets: Container[]; // варианты коробов для советов
  pallet: Pallet;
  tariff: Tariff;
  shrinkAllowance: number; // на сколько см можно уменьшить упаковку по каждой оси
}

export interface Placement {
  x: number; // левый нижний ближний угол, см от угла контейнера
  y: number;
  z: number;
  size: Dims; // размеры уже повёрнутого объекта
  order: number; // порядок появления в анимации, с 0
  layer: number; // номер слоя снизу, с 0 — для анимации слоями
}

export interface PackResult {
  count: number; // сколько объектов помещается
  orientation: Dims | null; // в каком положении класть; null, если не влезает ни одного
  grid: { nx: number; ny: number; nz: number }; // сколько по каждой оси, без учёта лимита веса
  fillPercent: number; // доля занятого объёма, 0–100
  limitedBy: 'space' | 'weight' | 'none';
  placements: Placement[];
}

export interface Advice {
  newDims: Dims;
  boxId: string;
  boxName: string;
  perBox: number;
  boxesTotal: number;
  palletsTotal: number;
  unitLiters: number;
  costTotal: number;
  savingTotal: number;
  savingPerUnit: number;
  text: string; // шаблонный текст; ИИ может заменить его своей формулировкой
}

export type WarningCode =
  | 'item_too_big_for_box'
  | 'box_overweight_single_item'
  | 'box_too_big_for_pallet'
  | 'pallet_overweight_single_box';

export interface CalcWarning {
  code: WarningCode;
  message: string;
}

export interface CalcResult {
  inBox: PackResult; // товар в коробе
  onPallet: PackResult; // короба на паллете
  boxesTotal: number;
  lastBoxCount: number; // сколько штук в последнем (неполном) коробе
  palletsTotal: number;
  unitLiters: number;
  logisticsPerUnit: number;
  logisticsTotal: number; // логистика по литрам за всю поставку
  boxDeliveryTotal: number; // доставка коробов на склад
  costTotal: number; // logisticsTotal + boxDeliveryTotal
  warnings: CalcWarning[];
  advice: Advice[];
}
