// Products that can be bought come first; out-of-stock ones go to the end.
// Array.sort is stable, so the existing order is kept inside each group.
export function inStockFirst(products) {
  return [...products].sort(
    (a, b) => Number(Number(b.stock) > 0) - Number(Number(a.stock) > 0)
  );
}
