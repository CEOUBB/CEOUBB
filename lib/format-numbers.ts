export const esClIntegerFormat = new Intl.NumberFormat("es-CL");

const esClOneDecimalFormat = new Intl.NumberFormat("es-CL", {
  maximumFractionDigits: 1,
});

export function formatChileanInteger(value: number): string {
  return esClIntegerFormat.format(value);
}

export function formatChileanDecimal(value: number): string {
  return esClOneDecimalFormat.format(value);
}
