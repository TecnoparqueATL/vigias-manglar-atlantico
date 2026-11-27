'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { ReporteCiudadano, SensorIoT } from '@/lib/types';

interface MapaCalorLandingProps {
  reportes: ReporteCiudadano[];
  sensores: SensorIoT[];
}

export default function MapaCalorLanding({ reportes, sensores }: MapaCalorLandingProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [10.92, -74.98],
      zoom: 10,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    // Halos de mapa de calor para reportes ciudadanos
    reportes.forEach((r) => {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon) || (r.lat === 0 && r.lon === 0)) return;
      const isAlta = r.prioridad === 'ALTA';
      const isMedia = r.prioridad === 'MEDIA';
      const baseColor = isAlta ? '#ef4444' : isMedia ? '#f59e0b' : '#22c55e';

      // Halo exterior difuso
      L.circle([r.lat, r.lon], {
        radius: isAlta ? 2400 : 1600,
        stroke: false,
        fillColor: baseColor,
        fillOpacity: 0.14,
      }).addTo(group);

      // Halo medio
      L.circle([r.lat, r.lon], {
        radius: isAlta ? 1200 : 850,
        stroke: false,
        fillColor: baseColor,
        fillOpacity: 0.28,
      }).addTo(group);

      // Núcleo intenso
      L.circleMarker([r.lat, r.lon], {
        radius: isAlta ? 7 : 5,
        color: '#ffffff',
        weight: 1,
        fillColor: baseColor,
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>${r.tipo}</strong><br/>${r.sector}<br/>Prioridad: <b>${r.prioridad}</b></div>`
        )
        .addTo(group);
    });

    // Estaciones de sensores IoT
    sensores.forEach((s) => {
      const sColor =
        s.estado === 'CRITICO' ? '#f43f5e' : s.estado === 'ALERTA' ? '#fbbf24' : '#2dd4bf';
      L.circleMarker([s.lat, s.lon], {
        radius: 6,
        color: '#0f172a',
        weight: 2,
        fillColor: sColor,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>${s.codigo} · ${s.nombre}</strong><br/>Salinidad: <b>${s.salinidad_ppt} ppt</b> · O₂: <b>${s.oxigeno_disuelto_mg_l} mg/L</b><br/>Estado: <b>${s.estado}</b></div>`
        )
        .addTo(group);
    });
  }, [reportes, sensores]);

  return (
    <div className="relative z-0 isolate rounded-[14px] overflow-hidden border border-[var(--borde)]">
      <div ref={containerRef} className="h-[360px] sm:h-[420px] w-full bg-[#0f172a]" />
    </div>
  );
}
