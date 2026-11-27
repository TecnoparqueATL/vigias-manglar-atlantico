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
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, { scrollWheelZoom: false }).setView([10.92, -74.98], 10);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap · C.R.A.',
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const t1 = setTimeout(() => map.invalidateSize(), 150);
    const t2 = setTimeout(() => map.invalidateSize(), 600);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    // Halos de mapa de calor para reportes ciudadanos
    reportes.forEach((r) => {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon) || (r.lat === 0 && r.lon === 0)) return;
      const isAlta = r.prioridad === 'ALTA';
      const isMedia = r.prioridad === 'MEDIA';
      const baseColor = isAlta ? '#dc2626' : isMedia ? '#d97706' : '#16a34a';

      L.circle([r.lat, r.lon], {
        radius: isAlta ? 2400 : 1600,
        stroke: false,
        fillColor: baseColor,
        fillOpacity: 0.16,
      }).addTo(group);

      L.circle([r.lat, r.lon], {
        radius: isAlta ? 1200 : 850,
        stroke: false,
        fillColor: baseColor,
        fillOpacity: 0.30,
      }).addTo(group);

      L.circleMarker([r.lat, r.lon], {
        radius: isAlta ? 7 : 5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: baseColor,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<div style="font-size:12px"><strong>${r.tipo}</strong><br/>${r.sector}<br/>Prioridad: <b>${r.prioridad}</b></div>`
        )
        .addTo(group);
    });

    // Estaciones de sensores IoT
    sensores.forEach((s) => {
      const sColor =
        s.estado === 'CRITICO' ? '#e11d48' : s.estado === 'ALERTA' ? '#f59e0b' : '#0d9488';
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

    map.invalidateSize();
  }, [reportes, sensores]);

  return (
    <div className="relative z-0 isolate rounded-[14px] overflow-hidden border border-[var(--borde)] bg-slate-100">
      <div ref={containerRef} style={{ height: '400px', width: '100%' }} />
    </div>
  );
}
