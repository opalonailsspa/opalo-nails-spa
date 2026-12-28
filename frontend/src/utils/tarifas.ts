/**
 * Utilidades de tarifas y fechas en zona horaria de Colombia (America/Bogota) - Ópalo Nails Spa.
 * Sin recargos ni tarifas de temporada de diciembre.
 */
export function obtenerHoyColombiaIso(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
}

export function esTarifaDesdeDiciembre(_fechaIso?: string | null): boolean {
  return false;
}

export const ALIAS_SERVICIOS_TARIFA: Record<string, string> = {
  'rubber': 'base ruber',
  'base rubber': 'base ruber',
  'dippign': 'dipping + semi',
  'diping': 'dipping + semi',
  'dipping': 'dipping + semi',
};

export function normalizarNombreServicioTarifa(texto?: string | null): string {
  const limpio = String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return ALIAS_SERVICIOS_TARIFA[limpio] || limpio;
}

export function obtenerFechaBogotaIso(fechaIso?: string | null): string {
  if (!fechaIso) return obtenerHoyColombiaIso();
  const limpio = fechaIso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return limpio;
  const d = new Date(limpio);
  if (isNaN(d.getTime())) return limpio.slice(0, 10);
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
}

export function obtenerPrecioServicioParaFecha(
  servicio: { precio: number; precioDiciembre?: number } | null | undefined,
  _fechaIso?: string | null
): number {
  if (!servicio) return 0;
  return Number(servicio.precio) || 0;
}
