'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { ReporteCiudadano, SectorResumen, SensorIoT } from '@/lib/types';

interface MapaManglarProps {
  mode?: 'mini' | 'main';
  center?: [number, number];
  markerPos?: [number, number] | null;
  onMarkerDrag?: (lat: number, lon: number) => void;
  sectorActivo?: SectorResumen | null;
  manglarGeo?: GeoJSON.GeoJsonObject | null;
  riesgoGeo?: GeoJSON.GeoJsonObject | null;
  secoGeo?: GeoJSON.GeoJsonObject | null;
  cambiosGeo?: GeoJSON.GeoJsonObject | null;
  prioridadesGeo?: GeoJSON.GeoJsonObject | null;
  reportes?: ReporteCiudadano[];
  sensores?: SensorIoT[];
  visibleLayers?: {
    manglar: boolean;
    riesgo: boolean;
    seco: boolean;
    cambios: boolean;
    prioridades?: boolean;
    sensores?: boolean;
  };
}

export default function MapaManglar({
  mode = 'main',
  center = [10.98, -74.96],
  markerPos,
  onMarkerDrag,
  sectorActivo,
  manglarGeo,
  riesgoGeo,
  secoGeo,
  cambiosGeo,
  prioridadesGeo,
  reportes = [],
  sensores = [],
  visibleLayers = {
    manglar: true,
    riesgo: true,
    seco: false,
    cambios: true,
    prioridades: true,
    sensores: true,
  },
}: MapaManglarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const layersRef = useRef<Record<string, L.Layer>>({});
  const reportesLayerRef = useRef<L.LayerGroup | null>(null);
  const sensoresLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, mode === 'mini' ? 12 : 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap · C.R.A.',
    }).addTo(map);

    if (mode === 'mini') {
      const markerIcon = L.divIcon({
        className: 'vigia-pin-marker',
        html: '<div style="width:20px;height:20px;border-radius:50%;background:#167a72;border:3px solid #fff;box-shadow:0 2px 8px rgba(16,41,58,0.4)"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const marker = L.marker(center, { draggable: true, icon: markerIcon }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onMarkerDrag?.(pos.lat, pos.lng);
      });
      markerRef.current = marker;
    } else {
      reportesLayerRef.current = L.layerGroup().addTo(map);
      sensoresLayerRef.current = L.layerGroup().addTo(map);
    }

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (mode === 'mini' && markerRef.current && markerPos) {
      markerRef.current.setLatLng(markerPos);
      mapRef.current?.panTo(markerPos);
    }
  }, [markerPos, mode]);

  useEffect(() => {
    if (mode === 'main' && sectorActivo && mapRef.current) {
      mapRef.current.setView(
        [sectorActivo.centro_wgs84.lat, sectorActivo.centro_wgs84.lon],
        11
      );
    }
  }, [sectorActivo, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    Object.values(layersRef.current).forEach((l) => {
      if (map.hasLayer(l)) map.removeLayer(l);
    });
    layersRef.current = {};

    if (manglarGeo) {
      const l = L.geoJSON(manglarGeo, {
        style: { color: '#3da57a', weight: 1.5, fillOpacity: 0.3 },
      });
      layersRef.current.manglar = l;
      if (mode === 'mini' || visibleLayers.manglar) l.addTo(map);
    }

    if (mode === 'main') {
      if (riesgoGeo) {
        const l = L.geoJSON(riesgoGeo, {
          style: { color: '#d9534a', weight: 2, fillOpacity: 0.42 },
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            layer.bindPopup(
              `<b>Amenaza / Riesgo</b><br>Causa: ${String(p.causa || 'N/D')}<br>Índice: ${String(p.indice_riesgo ?? 'N/D')}`
            );
          },
        });
        layersRef.current.riesgo = l;
        if (visibleLayers.riesgo) l.addTo(map);
      }

      if (secoGeo) {
        const l = L.geoJSON(secoGeo, {
          style: { color: '#f2b84b', weight: 2, fillOpacity: 0.4 },
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            layer.bindPopup(`<b>Sequía 2026</b><br>Sector: ${String(p.sector || 'N/D')}`);
          },
        });
        layersRef.current.seco = l;
        if (visibleLayers.seco) l.addTo(map);
      }

      if (cambiosGeo) {
        const l = L.geoJSON(cambiosGeo, {
          style: (f) => ({
            color: f?.properties?.tipo === 'ganancia' ? '#3ccbbe' : '#d9534a',
            weight: 2,
            fillOpacity: 0.4,
          }),
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            layer.bindPopup(
              `<b>Cambio confirmado: ${String(p.tipo || '')}</b><br>Área: ${String(p.area_ha ?? '')} ha`
            );
          },
        });
        layersRef.current.cambios = l;
        if (visibleLayers.cambios) l.addTo(map);
      }

      if (prioridadesGeo) {
        const l = L.geoJSON(prioridadesGeo, {
          style: (f) => {
            const prio = String(f?.properties?.prioridad || f?.properties?.nivel || '').toLowerCase();
            const color =
              prio.includes('alto') || prio.includes('alta')
                ? '#dc2626'
                : prio.includes('medio') || prio.includes('media')
                ? '#ea580c'
                : '#16a34a';
            return { color, weight: 1.5, fillOpacity: 0.38 };
          },
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            const prio = String(p.prioridad || p.nivel || 'N/D');
            const accion = String(p.accion || p.accion_conservacion || 'Conservación');
            const unidad = String(p.unidad_hidrografica || p.nombre || p.sector || 'Atlántico');
            const escenario = String(p.escenario || 'Escenario C.R.A.');
            layer.bindPopup(
              `<div style="font-family:system-ui,sans-serif;font-size:12px;color:#10293a">
                <strong style="font-size:13px;color:#167a72">Segmentación C.R.A. (Res. 1263)</strong><br>
                <span style="font-weight:bold;color:${
                  prio.toLowerCase().includes('alt') ? '#dc2626' : '#ea580c'
                }">Prioridad: ${prio}</span><br>
                <span>Acción: <b>${accion}</b></span><br>
                <span>Unidad: ${unidad}</span><br>
                <small style="color:#64748b">${escenario}</small>
              </div>`
            );
          },
        });
        layersRef.current.prioridades = l;
        if (visibleLayers.prioridades) l.addTo(map);
      }
    }
  }, [manglarGeo, riesgoGeo, secoGeo, cambiosGeo, prioridadesGeo, visibleLayers, mode]);

  // Capa de Reportes Ciudadanos
  useEffect(() => {
    if (mode !== 'main' || !reportesLayerRef.current) return;
    const grp = reportesLayerRef.current;
    grp.clearLayers();

    const pinIcon = L.icon({
      iconUrl: '/hackaton/brand/logos/vigia-simbolo.svg',
      iconSize: [28, 32],
      iconAnchor: [14, 32],
      popupAnchor: [0, -28],
    });

    reportes.forEach((r) => {
      const m = L.marker([r.lat, r.lon], { icon: pinIcon });
      const imgTag = r.foto_data_url
        ? `<div style="margin-top:6px;max-height:90px;overflow:hidden;border-radius:6px"><img src="${r.foto_data_url}" style="width:100%;height:auto;object-fit:cover" alt="Foto"></div>`
        : '';

      m.bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;min-width:180px;color:#191612">
          <strong style="font-size:13px;color:#10293a">${r.tipo}</strong><br>
          <span style="color:#666">${r.sector} · ±${r.accuracy}m</span><br>
          <span style="display:inline-block;padding:2px 8px;border-radius:12px;font-weight:bold;font-size:10px;margin-top:4px;background:${
            r.prioridad === 'ALTA' ? '#fde8e8;color:#b8382f' : '#e6f7f5;color:#167a72'
          }">Prioridad ${r.prioridad}</span>
          ${imgTag}
          <p style="margin:6px 0 0;font-size:11px;color:#444">${r.descripcion || 'Sin descripción'}</p>
        </div>`
      );
      grp.addLayer(m);
    });
  }, [reportes, mode]);

  // Capa de Sensores IoT en Vivo
  useEffect(() => {
    if (mode !== 'main' || !sensoresLayerRef.current) return;
    const grp = sensoresLayerRef.current;
    grp.clearLayers();

    if (visibleLayers.sensores === false) return;

    sensores.forEach((s) => {
      const color =
        s.estado === 'CRITICO' ? '#d9534a' : s.estado === 'ALERTA' ? '#f2b84b' : '#3ccbbe';

      const sensorIcon = L.divIcon({
        className: 'sensor-iot-beacon',
        html: `
          <div style="position:relative;width:30px;height:30px;display:grid;place-items:center">
            <div style="position:absolute;width:28px;height:28px;border-radius:50%;background:${color};opacity:0.28;animation:ping 2s cubic-bezier(0,0,0.2,1) infinite"></div>
            <div style="position:relative;width:20px;height:20px;border-radius:50%;background:${color};border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#10293a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -14],
      });

      const m = L.marker([s.lat, s.lon], { icon: sensorIcon });

      m.bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;min-width:230px;color:#191612;line-height:1.4">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #e2e8e2;padding-bottom:5px;margin-bottom:6px">
            <div>
              <strong style="font-size:13px;color:#10293a;display:block">${s.nombre}</strong>
              <small style="color:#666;font-family:monospace">${s.codigo} · ${s.sector_nombre}</small>
            </div>
            <span style="font-size:10px;font-weight:bold;padding:2px 8px;border-radius:10px;background:${
              s.estado === 'CRITICO'
                ? '#fde8e8;color:#b8382f'
                : s.estado === 'ALERTA'
                ? '#fef3c7;color:#92400e'
                : '#e6f7f5;color:#167a72'
            }">${s.estado}</span>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#f8faf8;padding:8px;border-radius:8px;border:1px solid #e8ede8;margin-bottom:6px">
            <div>
              <span style="font-size:10px;color:#666;display:block;text-transform:uppercase">Salinidad</span>
              <strong style="font-size:13px;color:#10293a">${s.salinidad_ppt} <small style="font-size:10px;font-weight:normal">ppt</small></strong>
            </div>
            <div>
              <span style="font-size:10px;color:#666;display:block;text-transform:uppercase">Temp. Agua</span>
              <strong style="font-size:13px;color:#10293a">${s.temperatura_agua_c} <small style="font-size:10px;font-weight:normal">°C</small></strong>
            </div>
            <div>
              <span style="font-size:10px;color:#666;display:block;text-transform:uppercase">pH</span>
              <strong style="font-size:13px;color:#10293a">${s.ph}</strong>
            </div>
            <div>
              <span style="font-size:10px;color:#666;display:block;text-transform:uppercase">Conductividad</span>
              <strong style="font-size:13px;color:#10293a">${s.conductividad_ms_cm} <small style="font-size:10px;font-weight:normal">mS/cm</small></strong>
            </div>
            <div>
              <span style="font-size:10px;color:#666;display:block;text-transform:uppercase">Oxígeno Disuelto</span>
              <strong style="font-size:13px;color:#10293a">${s.oxigeno_disuelto_mg_l} <small style="font-size:10px;font-weight:normal">mg/L</small></strong>
            </div>
          </div>

          <div style="background:#eef6f3;padding:6px 8px;border-radius:6px;font-size:11px;color:#164e3f;margin-bottom:6px">
            <strong>Sólidos Totales (TDS):</strong> ${s.solidos_totales_disueltos_ppm.toLocaleString('es-CO')} ppm
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;font-size:10px;color:#777">
            <span>Profundidad: ${s.profundidad_m}m</span>
            <span>Batería: ${s.bateria_porcentaje}%</span>
          </div>
        </div>`
      );

      grp.addLayer(m);
    });
  }, [sensores, visibleLayers.sensores, mode]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-[14px] overflow-hidden border border-[var(--borde)] shadow-inner z-0 ${
        mode === 'mini' ? 'h-64 sm:h-72' : 'h-[440px] sm:h-[500px]'
      }`}
    />
  );
}
