'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { ReporteCiudadano, SectorResumen } from '@/lib/types';

interface MapaManglarProps {
  mode: 'mini' | 'main';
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
  visibleLayers?: {
    manglar: boolean;
    riesgo: boolean;
    seco: boolean;
    cambios: boolean;
    prioridades?: boolean;
  };
}

export default function MapaManglar({
  mode,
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
  visibleLayers = { manglar: true, riesgo: true, seco: false, cambios: true, prioridades: true },
}: MapaManglarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const layersRef = useRef<Record<string, L.Layer>>({});
  const reportesLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, mode === 'mini' ? 12 : 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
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
    }

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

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
            const color = prio.includes('alta')
              ? '#b8382f'
              : prio.includes('media')
              ? '#8a5a00'
              : '#246b4a';
            return { color, weight: 2, fillOpacity: 0.35 };
          },
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            layer.bindPopup(
              `<b>Prioridad C.R.A.: ${String(p.prioridad || p.nivel || 'N/D')}</b><br>${String(p.sector || p.zona || '')}`
            );
          },
        });
        layersRef.current.prioridades = l;
        if (visibleLayers.prioridades) l.addTo(map);
      }
    }
  }, [manglarGeo, riesgoGeo, secoGeo, cambiosGeo, prioridadesGeo, visibleLayers, mode]);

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
      if (!r.lat || !r.lon) return;
      const m = L.marker([r.lat, r.lon], { icon: pinIcon });
      m.bindPopup(`<b>${r.tipo}</b><br>${r.sector}<br>Estado: ${r.estado_cra}`);
      m.addTo(grp);
    });
  }, [reportes, mode]);

  useEffect(() => {
    if (mode === 'mini' && markerPos && markerRef.current && mapRef.current) {
      markerRef.current.setLatLng(markerPos);
      mapRef.current.setView(markerPos, 14);
    }
  }, [markerPos, mode]);

  useEffect(() => {
    if (mode === 'main' && sectorActivo?.bbox_wgs84 && mapRef.current) {
      const [minLon, minLat, maxLon, maxLat] = sectorActivo.bbox_wgs84;
      mapRef.current.fitBounds(
        [
          [minLat, minLon],
          [maxLat, maxLon],
        ],
        { padding: [20, 20] }
      );
    }
  }, [sectorActivo, mode]);

  return (
    <div
      ref={containerRef}
      className={
        mode === 'mini'
          ? 'relative z-0 isolate h-60 w-full rounded-[12px] border border-[var(--borde)] overflow-hidden'
          : 'relative z-0 isolate h-[440px] w-full rounded-[12px] border border-[var(--borde)] overflow-hidden'
      }
    />
  );
}
