/**
 * Live heat-stress warning for the farmer's village.
 * Weather: Open-Meteo (free, no key). THI (temperature-humidity index, °F form):
 * THI = T - 0.55 × (1 - RH) × (T - 58)  [Texas A&M AgriLife]
 * Bands: <72 none, 72-79 mild, 80-89 moderate, ≥90 severe.
 */

export interface HeatNow {
  tempC: number;
  rh: number;
  thi: number;
  band: 'none' | 'mild' | 'moderate' | 'severe';
  peakThi: number;
  peakHour: number | null;
}

export function thi(tempC: number, rhPct: number): number {
  const t = (tempC * 9) / 5 + 32;
  const rh = rhPct / 100;
  return Math.round((t - 0.55 * (1 - rh) * (t - 58)) * 10) / 10;
}

export function band(v: number): HeatNow['band'] {
  return v >= 90 ? 'severe' : v >= 80 ? 'moderate' : v >= 72 ? 'mild' : 'none';
}

export async function heatNow(lat: number, lon: number): Promise<HeatNow> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,relative_humidity_2m&hourly=temperature_2m,relative_humidity_2m&forecast_days=1&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`weather HTTP ${res.status}`);
  const d = (await res.json()) as {
    current: { temperature_2m: number; relative_humidity_2m: number };
    hourly: { time: string[]; temperature_2m: number[]; relative_humidity_2m: number[] };
  };
  const now = thi(d.current.temperature_2m, d.current.relative_humidity_2m);
  let peak = now;
  let peakHour: number | null = null;
  d.hourly.time.forEach((t, i) => {
    const v = thi(d.hourly.temperature_2m[i], d.hourly.relative_humidity_2m[i]);
    if (v > peak) {
      peak = v;
      peakHour = new Date(t).getHours();
    }
  });
  return { tempC: d.current.temperature_2m, rh: d.current.relative_humidity_2m, thi: now, band: band(Math.max(now, peak)), peakThi: peak, peakHour };
}

export const HEAT_TEXT: Record<HeatNow['band'], { hi: string; en: string }> = {
  none: { hi: 'आज गर्मी का ख़तरा नहीं।', en: 'No heat stress today.' },
  mild: { hi: 'आज हल्की गर्मी। पानी भरपूर रखिए।', en: 'Mild heat today. Keep plenty of water.' },
  moderate: { hi: 'आज गर्मी ज़्यादा है। दोपहर में छाँव और पानी ज़रूरी।', en: 'High heat today. Shade and water at midday.' },
  severe: { hi: 'आज गर्मी ख़तरनाक है! दोपहर 12 से 4 पशु छाँव में, बार-बार पानी डालिए।', en: 'Dangerous heat today! Keep animals in shade 12-4 and wet them often.' },
};
