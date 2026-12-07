"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import type { Feature, FeatureCollection, GeoJsonObject, Point } from "geojson";
import "leaflet/dist/leaflet.css";

export type Station = { id: string; name: string; address: string; latitude: number; longitude: number };

const customerIcon = L.divIcon({
  className: "fuel-map-customer-icon",
  html: '<span class="fuel-map-customer-dot"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

export default function FuelStationMap({
  latitude,
  longitude,
  stations,
  selectedStationId,
  onSelectStation,
}: {
  latitude?: number;
  longitude?: number;
  stations: Station[];
  selectedStationId: string;
  onSelectStation: (station: Station) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const stationLayers = useRef(new Map<string, L.CircleMarker>());
  const selectedStationIdRef = useRef(selectedStationId);
  const stationFeatures = useMemo<FeatureCollection<Point>>(() => ({
    type: "FeatureCollection",
    features: stations.map((station) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [station.longitude, station.latitude] },
      properties: station,
    })),
  }), [stations]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stationLayersForMap = stationLayers.current;

    // Leaflet owns this DOM node for the life of the effect. Removing the map
    // before cleanup lets React Strict Mode safely mount a fresh instance.
    const map = L.map(container, { scrollWheelZoom: true, preferCanvas: true }).setView([22.5, 79], 5);
    mapRef.current = map;
    stationLayersForMap.clear();

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    L.geoJSON(stationFeatures as GeoJsonObject, {
      pointToLayer: (feature: Feature<Point>, latlng: L.LatLng) => {
        const station = feature.properties as Station;
        const selected = station.id === selectedStationIdRef.current;
        const marker = L.circleMarker(latlng, {
          radius: selected ? 7 : 5,
          color: "#fff",
          weight: selected ? 2 : 1,
          fillColor: selected ? "#f15a24" : "#092b68",
          fillOpacity: 0.95,
        });
        stationLayersForMap.set(station.id, marker);
        return marker;
      },
      onEachFeature: (feature: Feature<Point>, layer: L.Layer) => {
        const station = feature.properties as Station;
        const popup = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = station.name;
        popup.append(title);
        if (station.address) {
          const address = document.createElement("div");
          address.textContent = station.address;
          popup.append(address);
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "fuel-map-select";
        button.textContent = "Select this pump";
        button.onclick = () => onSelectStation(station);
        popup.append(button);
        const marker = layer as L.CircleMarker;
        marker.bindPopup(popup);
        marker.on("click", () => onSelectStation(station));
      },
    }).addTo(map);

    const points: [number, number][] = stations.map((station) => [station.latitude, station.longitude]);
    const fitFrame = window.requestAnimationFrame(() => {
      map.invalidateSize();
      if (points.length > 1) map.fitBounds(points, { padding: [24, 24], maxZoom: 6 });
      else if (points.length === 1) map.setView(points[0], 5);
      else map.setView([22.5, 79], 5);
    });

    return () => {
      window.cancelAnimationFrame(fitFrame);
      map.off();
      map.remove();
      customerMarkerRef.current = null;
      if (mapRef.current === map) mapRef.current = null;
      stationLayersForMap.clear();
    };
  }, [stations, stationFeatures, onSelectStation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    customerMarkerRef.current?.remove();
    customerMarkerRef.current = null;

    const customerLatitude = Number(latitude);
    const customerLongitude = Number(longitude);
    const customerValid = latitude !== undefined && longitude !== undefined
      && Number.isFinite(customerLatitude) && Number.isFinite(customerLongitude)
      && Math.abs(customerLatitude) <= 90 && Math.abs(customerLongitude) <= 180;
    const points: [number, number][] = stations.map((station) => [station.latitude, station.longitude]);
    if (customerValid) {
      customerMarkerRef.current = L.marker([customerLatitude, customerLongitude], { icon: customerIcon, zIndexOffset: 1000 })
        .bindPopup("Your delivery location")
        .addTo(map);
      points.push([customerLatitude, customerLongitude]);
    }
    if (points.length > 1) map.fitBounds(points, { padding: [24, 24], maxZoom: 6 });
    else if (points.length === 1) map.setView(points[0], 5);
  }, [latitude, longitude, stations]);

  useEffect(() => {
    selectedStationIdRef.current = selectedStationId;
    stationLayers.current.forEach((marker, stationId) => {
      const selected = stationId === selectedStationId;
      marker.setStyle({
        radius: selected ? 7 : 5,
        weight: selected ? 2 : 1,
        fillColor: selected ? "#f15a24" : "#092b68",
      });
    });
  }, [selectedStationId]);

  return (
    <div className="fuel-map-wrap">
      <div ref={containerRef} className="leaflet-container" style={{ height: 420, width: "100%" }} />
      <div className="fuel-map-legend"><span><i className="fuel-map-legend-station" />IndianOil petrol pump (select on map)</span>{latitude !== undefined && <span><i className="fuel-map-legend-customer" />Customer location</span>}</div>
      <p className="fuel-map-attribution">Pump locations: <a href="https://github.com/bertythomas/india-fuel-stations" target="_blank" rel="noreferrer">India Fuel Outlets dataset (CC BY 4.0)</a>. Unofficial data.</p>
    </div>
  );
}
