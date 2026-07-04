import type { ActivoFormula } from '@/db/schema';

// ---- Fechas ----
export function hoyISO(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function sumarMeses(iso: string, meses: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const f = new Date(Date.UTC(y, m - 1 + meses, d));
  return f.toISOString().slice(0, 10);
}

export function fechaAR(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// ---- Lote ----
export function formatoLote(prefijo: string, numero: number | null): string {
  if (numero == null) return `${prefijo} / P—`;
  return `${prefijo} / P${String(numero).padStart(3, '0')}`;
}

// ---- Dosis por cápsula ----
// Si la fórmula es "cada 2 cápsulas contiene", la dosis por cápsula
// es la dosis de la receta dividida por 2. Ej: 500 mg -> 250 mg.
export function dosisPorCapsula(a: ActivoFormula, cadaN: number): string {
  const v = a.dosis / (cadaN || 1);
  const redondeado = Math.round(v * 1000) / 1000;
  return `${redondeado} ${a.unidad}`;
}

export function dosisReceta(a: ActivoFormula): string {
  return `${a.dosis} ${a.unidad}`;
}

// ---- Cálculo de cápsulas ----
// 60 días con "cada 1 cápsula" = 60 cápsulas; con "cada 2" = 120.
export function capsulasSugeridas(dias: number | null, cadaN: number): number | null {
  if (!dias) return null;
  return dias * (cadaN || 1);
}
