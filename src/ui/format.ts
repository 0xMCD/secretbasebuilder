/** A size's name, from its place among the kind's sizes (smallest first). */
export function sizeLabel(index: number): string {
  return ['S', 'M', 'L', 'XL'][index] ?? 'XXL';
}
