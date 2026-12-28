import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './VenueMapPicker.css';

const DEFAULT_LAT = 24.6865;
const DEFAULT_LNG = 92.7483;

const TILE_LAYERS = {
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 19,
  },
};

function createNccPinIcon() {
  return L.divIcon({
    className: 'vmp-pin-wrap',
    html: `
      <svg width="30" height="40" viewBox="0 0 30 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M15 1C7.268 1 1 7.268 1 15c0 10.5 14 23.5 14 23.5S29 25.5 29 15C29 7.268 22.732 1 15 1Z" fill="#1a237e" stroke="#ffffff" stroke-width="2"/>
        <circle cx="15" cy="15" r="5.5" fill="#ffc107"/>
      </svg>
    `,
    iconSize: [30, 40],
    iconAnchor: [15, 39],
  });
}

function parseCoord(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Reusable interactive Venue Map Picker (Leaflet + OpenStreetMap / Esri Satellite)
 * Zero API key, zero billing, custom SVG pin (Vite-safe), modal resize-safe.
 */
export default function VenueMapPicker({
  lat,
  lng,
  radiusMeters = 100,
  onChange = () => {},
  height = 240,
  readOnly = false,
  showHint = true,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const [layerMode, setLayerMode] = useState('street');

  onChangeRef.current = onChange;

  const safeLat = parseCoord(lat, DEFAULT_LAT);
  const safeLng = parseCoord(lng, DEFAULT_LNG);
  const safeRadius = Math.max(20, Math.min(500, Number(radiusMeters) || 100));

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [safeLat, safeLng],
      zoom: 17,
      zoomControl: true,
      scrollWheelZoom: !readOnly,
    });

    const tileCfg = TILE_LAYERS.street;
    tileRef.current = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attribution,
      maxZoom: tileCfg.maxZoom,
    }).addTo(map);

    const marker = L.marker([safeLat, safeLng], {
      draggable: !readOnly,
      icon: createNccPinIcon(),
    }).addTo(map);

    const circle = L.circle([safeLat, safeLng], {
      radius: safeRadius,
      color: '#1a237e',
      weight: 2,
      fillColor: '#1a237e',
      fillOpacity: 0.14,
    }).addTo(map);

    if (!readOnly) {
      const emitCoords = (nextLat, nextLng) => {
        onChangeRef.current(
          Number(nextLat.toFixed(6)),
          Number(nextLng.toFixed(6))
        );
      };

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        circle.setLatLng(pos);
        emitCoords(pos.lat, pos.lng);
      });

      map.on('click', (e) => {
        marker.setLatLng(e.latlng);
        circle.setLatLng(e.latlng);
        emitCoords(e.latlng.lat, e.latlng.lng);
      });
    }

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    // Fix half-rendered tiles when mounted inside a modal dialog
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between Street (OpenStreetMap) & Satellite (Esri World Imagery)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const cfg = TILE_LAYERS[layerMode] || TILE_LAYERS.street;
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    if (circleRef.current) circleRef.current.bringToFront();
  }, [layerMode]);

  // Sync pin & pan when coordinates change externally (manual input or Use Current GPS)
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    if (!map || !marker || !circle) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - safeLat) > 0.000002 ||
      Math.abs(current.lng - safeLng) > 0.000002;
    if (moved) {
      marker.setLatLng([safeLat, safeLng]);
      circle.setLatLng([safeLat, safeLng]);
      map.panTo([safeLat, safeLng], { animate: true });
    }
  }, [safeLat, safeLng]);

  // Live resize of the shaded Range circle
  useEffect(() => {
    if (circleRef.current) {
      circleRef.current.setRadius(safeRadius);
    }
  }, [safeRadius]);

  return (
    <div className="vmp-root">
      <div className="vmp-frame" style={{ height: `${height}px` }}>
        <div ref={containerRef} className="vmp-map" />
        <div className="vmp-layer-toggle" role="group" aria-label="Map view">
          <button
            type="button"
            className={`vmp-layer-btn${layerMode === 'street' ? ' active' : ''}`}
            onClick={() => setLayerMode('street')}
          >
            Street
          </button>
          <button
            type="button"
            className={`vmp-layer-btn${layerMode === 'satellite' ? ' active' : ''}`}
            onClick={() => setLayerMode('satellite')}
          >
            Satellite
          </button>
        </div>
      </div>
      {showHint && (
        <p className="vmp-hint">
          {readOnly ? (
            <>Read-only preview — shaded circle = <strong>{safeRadius} m</strong> range. Edit in Session Settings.</>
          ) : (
            <>Click on the map or drag the pin onto the exact ground. Shaded circle = <strong>{safeRadius} m</strong> range.</>
          )}
        </p>
      )}
    </div>
  );
}
