export function selectCars(cars, filters, favorites) {
  const { brand, min, max, mileage, starred, sort } = filters;
  const result = cars.filter(
    (c) =>
      (!starred || favorites.includes(c.id)) &&
      (!brand || brand === c.brand) &&
      (!min || c.price >= Number(min)) &&
      (!max || c.price <= Number(max)) &&
      (!mileage || c.mileage <= Number(mileage)),
  );
  if (sort === "cheap") result.sort((a, b) => a.price - b.price);
  if (sort === "expensive") result.sort((a, b) => b.price - a.price);
  if (sort === "mileage") result.sort((a, b) => a.mileage - b.mileage);
  return result;
}
