'use client';

import { useEffect, useState } from 'react';
import { CloudRain, Thermometer, Waves, Wind } from 'lucide-react';
import { guardarCacheTelemetria, leerCacheTelemetria } from '@/lib/indexeddb';
import type { SectorResumen, TelemetriaSector } from '@/lib/types';

interface TelemetriaCardsProps {
  sector: SectorResumen | null;
}

export default function TelemetriaCards({ sector }: TelemetriaCardsProps) {
  const [data, setData] = useState<TelemetriaSector>({
    temp: '—',
    wind: '—',
    rain: '—',
    wave: '—',
    source: 'Cargando telemetría...',
  });

  useEffect(() => {
    if (!sector) return;
    let active = true;

    async function load() {
      if (!sector) return;
      const cacheKey = `meteo_${sector.zona}`;
      const { lat, lon } = sector.centro_wgs84;
      try {
        if (!navigator.onLine) throw new Error('offline');
        const [wRes, mRes] = await Promise.all([
          fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,wind_speed_10m&timezone=America%2FBogota`
          ),
          fetch(
            `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=wave_height`
          ),
        ]);
        const wJson = wRes.ok ? await wRes.json() : null;
        const mJson = mRes.ok ? await mRes.json() : null;
        const payload: TelemetriaSector = {
          temp: wJson?.current?.temperature_2m ?? 'N/D',
          wind: wJson?.current?.wind_speed_10m ?? 'N/D',
          rain: wJson?.current?.precipitation ?? 0,
          wave: mJson?.current?.wave_height ?? 'N/A',
          source: 'En vivo · Open-Meteo',
        };
        await guardarCacheTelemetria(cacheKey, payload);
        if (active) setData(payload);
      } catch {
        const cached = await leerCacheTelemetria(cacheKey);
        if (active) {
          if (cached?.data) {
            setData({
              ...cached.data,
              source: `Caché offline (${new Date(cached.updated_at).toLocaleTimeString('es-CO')})`,
            });
          } else {
            setData({
              temp: '—',
              wind: '—',
              rain: '—',
              wave: '—',
              source: 'Sin conexión ni caché previo',
            });
          }
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [sector]);

  return (
    <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
      <h3 className="text-base font-black text-[#253526] mb-1">Telemetría Ambiental en Vivo</h3>
      <p className="text-xs text-[#6b786e] mb-3">{sector?.sector || 'Selecciona un sector'}</p>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#6b786e]">
            <Thermometer className="w-4 h-4 text-[#4b9e55]" />
            <span>Temperatura</span>
          </div>
          <strong className="text-base font-black text-[#253526]">
            {data.temp !== '—' ? `${data.temp} °C` : '—'}
          </strong>
        </div>

        <div className="bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#6b786e]">
            <Wind className="w-4 h-4 text-[#4b9e55]" />
            <span>Viento</span>
          </div>
          <strong className="text-base font-black text-[#253526]">
            {data.wind !== '—' ? `${data.wind} km/h` : '—'}
          </strong>
        </div>

        <div className="bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#6b786e]">
            <CloudRain className="w-4 h-4 text-[#4b9e55]" />
            <span>Lluvia</span>
          </div>
          <strong className="text-base font-black text-[#253526]">
            {data.rain !== '—' ? `${data.rain} mm` : '—'}
          </strong>
        </div>

        <div className="bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#6b786e]">
            <Waves className="w-4 h-4 text-[#4b9e55]" />
            <span>Oleaje</span>
          </div>
          <strong className="text-base font-black text-[#253526]">
            {data.wave !== '—' && data.wave !== 'N/A' ? `${data.wave} m` : 'N/A'}
          </strong>
        </div>
      </div>

      <p className="text-xs text-[#6b786e] mt-2.5">{data.source}</p>
    </div>
  );
}
