export type UnitConversion = {
  from_unit: string;
  to_unit: string;
  multiplier: number;
};

export function convertQuantity(
  value: number,
  fromUnit: string,
  toUnit: string,
  conversionsTable: UnitConversion[]
) {
  if (fromUnit === toUnit) return value;
  const conversion = conversionsTable.find(
    (row) => row.from_unit === fromUnit && row.to_unit === toUnit
  );
  if (!conversion) return null;
  return Number((value * conversion.multiplier).toFixed(4));
}
