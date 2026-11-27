'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { SectorResumen } from '@/lib/types';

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
  visibleLayers?: {
    manglar: boolean;
    riesgo: boolean;
    seco: boolean;
    cambios: boolean;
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
  visibleLayers = { manglar: true, riesgo: true, seco: false, cambios: true },
}: MapaManglarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const layersRef = useRef<Record<string, L.Layer>>({});

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, mode === 'mini' ? 12 : 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
    }).addTo(map);

    if (mode === 'mini') {
      const markerIcon = L.divIcon({
        className: 'custom-pin',
        html: '<div style="width:18px;height:18px;border-radius:50%;background:#4b9e55;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.45)"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      const marker = L.marker(center, { draggable: true, icon: markerIcon }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onMarkerDrag?.(pos.lat, pos.lng);
      });
      markerRef.current = marker;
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
        style: { color: '#22c55e', weight: 1.5, fillOpacity: 0.28 },
      });
      layersRef.current.manglar = l;
      if (mode === 'mini' || visibleLayers.manglar) l.addTo(map);
    }

    if (mode === 'main') {
      if (riesgoGeo) {
        const l = L.geoJSON(riesgoGeo, {
          style: { color: '#ef4444', weight: 2, fillOpacity: 0.45 },
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            layer.bindPopup(
              `<b>Parche en riesgo</b><br>Causa: ${String(p.causa || 'N/D')}<br>Índice riesgo: ${String(p.indice_riesgo ?? 'N/D')}`
            );
          },
        });
        layersRef.current.riesgo = l;
        if (visibleLayers.riesgo) l.addTo(map);
      }

      if (secoGeo) {
        const l = L.geoJSON(secoGeo, {
          style: { color: '#f59e0b', weight: 2, fillOpacity: 0.4 },
          onEachFeature: (f, layer) => {
            const p = (f.properties || {}) as Record<string, unknown>;
            layer.bindPopup(`<b>Anomalía Sequía 2026</b><br>Sector: ${String(p.sector || 'N/D')}`);
          },
        });
        layersRef.current.seco = l;
        if (visibleLayers.seco) l.addTo(map);
      }

      if (cambiosGeo) {
        const l = L.geoJSON(cambiosGeo, {
          style: (f) => ({
            color: f?.properties?.tipo === 'ganancia' ? '#38bdf8' : '#fb7185',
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
    }
  }, [manglarGeo, riesgoGeo, secoGeo, cambiosGeo, visibleLayers, mode]);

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
          ? 'h-60 w-full rounded-lg border border-[#e2e8e2] overflow-hidden'
          : 'h-[440px] w-full rounded-lg border border-[#e2e8e2] overflow-hidden mt-3'
      }
    />
  );
}
