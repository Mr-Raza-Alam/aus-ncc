import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './VenueMapPicker.css';

const DEFAULT_LAT = 24.6865;
const DEFAULT_LNG = 92.7483;
const MIN_ZOOM = 13;
const MAX_ZOOM = 19;

const TILE_LAYERS = {
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    maxNativeZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    maxNativeZoom: 17,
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
    popupAnchor: [0, -34],
  });
}

function parseCoord(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatShortPlace(data) {
  if (!data) return '';
  const addr = data.address || {};
  const primary =
    data.name ||
    addr.amenity ||
    addr.building ||
    addr.leisure ||
    addr.road ||
    addr.pedestrian ||
    addr.neighbourhood ||
    addr.suburb ||
    '';
  const secondary = [
    addr.suburb !== primary ? addr.suburb : '',
    addr.village !== primary ? addr.village : '',
    addr.city || addr.town || addr.county || '',
  ].filter(Boolean);

  const parts = [];
  if (primary) parts.push(primary);
  for (const s of secondary) {
    if (!parts.some((p) => p.toLowerCase() === s.toLowerCase())) {
      parts.push(s);
    }
    if (parts.length >= 3) break;
  }
  if (parts.length > 0) return parts.join(', ');
  return data.display_name || '';
}

function buildPopupHtml(label, lat, lng, isLoading = false) {
  const coords = `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`;
  const body = isLoading
    ? '<span class="vmp-popup-loading">Looking up place name…</span>'
    : `<strong>${escapeHtml(label || 'Pinned location')}</strong>`;
  return `
    <div class="vmp-popup">
      ${body}
      <div class="vmp-popup-coords">${escapeHtml(coords)}</div>
    </div>
  `;
}

/**
 * Reusable interactive Venue Map Picker (Leaflet + OpenStreetMap / Esri Satellite)
 * Zero API key, zero billing, custom SVG pin (Vite-safe), modal resize-safe,
 * click-to-view reverse-geocoded place name via OpenStreetMap Nominatim.
 */
export default function VenueMapPicker({
  lat,
  lng,
  radiusMeters = 100,
  onChange = () => {},
  onPlaceSelect = null,
  height = 360,
  readOnly = false,
  showHint = true,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const placeCacheRef = useRef(new Map());
  const abortRef = useRef(null);
  const debounceRef = useRef(null);
  const latestCoordsRef = useRef({ lat: DEFAULT_LAT, lng: DEFAULT_LNG });

  const [layerMode, setLayerMode] = useState('street');
  const [placeName, setPlaceName] = useState('');
  const [placeLoading, setPlaceLoading] = useState(false);

  onChangeRef.current = onChange;

  const safeLat = parseCoord(lat, DEFAULT_LAT);
  const safeLng = parseCoord(lng, DEFAULT_LNG);
  const safeRadius = Math.max(20, Math.min(500, Number(radiusMeters) || 100));
  latestCoordsRef.current = { lat: safeLat, lng: safeLng };

  const resolvePlaceName = useCallback(async (targetLat, targetLng, { openPopup = false } = {}) => {
    const key = `${Number(targetLat).toFixed(5)},${Number(targetLng).toFixed(5)}`;
    const marker = markerRef.current;

    if (placeCacheRef.current.has(key)) {
      const cached = placeCacheRef.current.get(key);
      setPlaceName(cached);
      setPlaceLoading(false);
      if (marker) {
        marker.setPopupContent(buildPopupHtml(cached, targetLat, targetLng, false));
        if (openPopup) marker.openPopup();
      }
      return cached;
    }

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setPlaceLoading(true);
    if (marker) {
      marker.setPopupContent(buildPopupHtml('', targetLat, targetLng, true));
      if (openPopup) marker.openPopup();
    }

    try {
      const url =
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
        `&lat=${encodeURIComponent(targetLat)}&lon=${encodeURIComponent(targetLng)}` +
        `&zoom=18&addressdetails=1&accept-language=en`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error('Reverse geocode unavailable');
      const data = await res.json();
      const shortName = formatShortPlace(data) || 'Place name unavailable';
      placeCacheRef.current.set(key, shortName);

      if (abortRef.current === controller) {
        setPlaceName(shortName);
        setPlaceLoading(false);
        if (markerRef.current) {
          markerRef.current.setPopupContent(
            buildPopupHtml(shortName, targetLat, targetLng, false)
          );
        }
      }
      return shortName;
    } catch (err) {
      if (err?.name === 'AbortError') return '';
      if (abortRef.current === controller) {
        setPlaceName('');
        setPlaceLoading(false);
        if (markerRef.current) {
          markerRef.current.setPopupContent(
            buildPopupHtml('Place name unavailable', targetLat, targetLng, false)
          );
        }
      }
      return '';
    }
  }, []);

  const schedulePlaceLookup = useCallback((targetLat, targetLng) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const key = `${Number(targetLat).toFixed(5)},${Number(targetLng).toFixed(5)}`;
    if (placeCacheRef.current.has(key)) {
      resolvePlaceName(targetLat, targetLng);
      return;
    }
    debounceRef.current = setTimeout(() => {
      resolvePlaceName(targetLat, targetLng);
    }, 450);
  }, [resolvePlaceName]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [safeLat, safeLng],
      zoom: 17,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomControl: true,
      scrollWheelZoom: !readOnly,
    });
    // Keep required copyright attribution without the external Leaflet promo link
    map.attributionControl.setPrefix(false);
    // Metric scale bar so admins can verify real ground size (e.g., 30 m radius = 60 m across)
    L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 120 }).addTo(map);

    const tileCfg = TILE_LAYERS.street;
    tileRef.current = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attribution,
      minZoom: tileCfg.minZoom,
      maxZoom: tileCfg.maxZoom,
      maxNativeZoom: tileCfg.maxNativeZoom,
    }).addTo(map);

    const marker = L.marker([safeLat, safeLng], {
      draggable: !readOnly,
      icon: createNccPinIcon(),
    }).addTo(map);

    marker.bindPopup(buildPopupHtml('', safeLat, safeLng, true), {
      maxWidth: 260,
      closeButton: true,
    });

    marker.on('click', () => {
      const pos = marker.getLatLng();
      resolvePlaceName(pos.lat, pos.lng, { openPopup: true });
    });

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
        schedulePlaceLookup(pos.lat, pos.lng);
      });

      map.on('click', (e) => {
        marker.setLatLng(e.latlng);
        circle.setLatLng(e.latlng);
        emitCoords(e.latlng.lat, e.latlng.lng);
        schedulePlaceLookup(e.latlng.lat, e.latlng.lng);
      });
    }

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    // Resolve initial label subtly after mount
    schedulePlaceLookup(safeLat, safeLng);

    // Fix half-rendered tiles when mounted inside a modal dialog
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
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
      minZoom: cfg.minZoom,
      maxZoom: cfg.maxZoom,
      maxNativeZoom: cfg.maxNativeZoom,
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
      schedulePlaceLookup(safeLat, safeLng);
    }
  }, [safeLat, safeLng, schedulePlaceLookup]);

  // Live resize of the shaded Range circle
  useEffect(() => {
    if (circleRef.current) {
      circleRef.current.setRadius(safeRadius);
    }
  }, [safeRadius]);

  const canUsePlaceName =
    Boolean(onPlaceSelect) &&
    !readOnly &&
    !placeLoading &&
    placeName &&
    placeName !== 'Place name unavailable';

  return (
    <div className="vmp-root">
      <div className="vmp-frame" style={{ '--vmp-height': `${height}px` }}>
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

      {(placeLoading || placeName) && (
        <div className="vmp-place-bar">
          <span className="vmp-place-text">
            {placeLoading
              ? 'Looking up place name…'
              : placeName}
          </span>
          {canUsePlaceName && (
            <button
              type="button"
              className="vmp-use-name-btn"
              onClick={() => onPlaceSelect(placeName)}
            >
              Use name
            </button>
          )}
        </div>
      )}

      {showHint && (
        <p className="vmp-hint">
          {readOnly ? (
            <>Read-only preview — tap the pin for place name. Shaded circle = <strong>{safeRadius} m</strong> range.</>
          ) : (
            <>Click on the map or drag the pin onto the exact ground (tap the pin for its place name). Shaded circle = <strong>{safeRadius} m</strong> range.</>
          )}
        </p>
      )}
    </div>
  );
}
