/**
 * Cálculo oficial del Dígito de Verificación (DV) DIAN Colombia.
 * Algoritmo módulo 11 con factores primos DIAN.
 */
const DIAN_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function calculateDianDV(nit: string): string {
  const cleanNit = nit.replace(/\D/g, '');
  if (!cleanNit || cleanNit.length > 15) {
    throw new Error('NIT inválido para cálculo de DV');
  }

  let sum = 0;
  const len = cleanNit.length;
  for (let i = 0; i < len; i++) {
    const digit = parseInt(cleanNit[len - 1 - i], 10);
    sum += digit * DIAN_WEIGHTS[i];
  }

  const remainder = sum % 11;
  if (remainder === 0 || remainder === 1) {
    return String(remainder);
  }
  return String(11 - remainder);
}

export function validateDianNit(nit: string, dv: string): boolean {
  try {
    return calculateDianDV(nit) === dv.trim();
  } catch {
    return false;
  }
}
