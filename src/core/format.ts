/** Число по-русски: 12 345,5. Без Intl — рантайм Lé.codes может его не иметь. */
export function fmt(n: number, digits = 2): string {
  const k = 10 ** digits;
  const r = Math.round(n * k) / k;
  const sign = r < 0 ? '-' : '';
  const [int, frac] = Math.abs(r).toString().split('.');
  const grouped = int.length > 4 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : int;
  return sign + grouped + (frac ? ',' + frac : '');
}
