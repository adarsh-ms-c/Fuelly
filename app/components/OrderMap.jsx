
"use client";

import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function MapResize({ positions }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();

      if (positions.length > 1) {
        map.fitBounds(positions, {
          padding: [45, 45],
          maxZoom: 16,
        });
      } else if (positions.length === 1) {
        map.setView(positions[0], 16);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [map, positions]);

  return null;
}

const customerIcon = L.divIcon({
  className: "",
  html: `<div style="
    background:#ef4444;
    width:20px;
    height:20px;
    border:3px solid white;
    border-radius:50%;
    box-shadow:0 1px 6px #000;
  "></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

const partnerIcon = L.divIcon({
  className: "",
  html: `<div style="
    background:#22c55e;
    width:20px;
    height:20px;
    border:3px solid white;
    border-radius:50%;
    box-shadow:0 1px 6px #000;
  "></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

const stationIcon = L.divIcon({
  className: "",
  html: `<div style="
    display:grid;
    place-items:center;
    background:#1e3a8a;
    width:30px;
    height:30px;
    border:3px solid white;
    border-radius:50%;
    box-shadow:0 1px 6px #000;
    color:white;
    font-size:16px;
    font-weight:700;
    line-height:1;
  ">⛽</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

export default function OrderMap({
  latitude,
  longitude,
  address,
  partnerLatitude,
  partnerLongitude,
  partnerName,
  pickupStationName,
  pickupStationAddress,
  pickupStationLatitude,
  pickupStationLongitude,
}) {
  const customerLat = Number(latitude);
  const customerLng = Number(longitude);

  const partnerLat = Number(partnerLatitude);
  const partnerLng = Number(partnerLongitude);
  const stationLat = Number(pickupStationLatitude);
  const stationLng = Number(pickupStationLongitude);

  const customerValid =
    Number.isFinite(customerLat) &&
    Number.isFinite(customerLng) &&
    Math.abs(customerLat) <= 90 &&
    Math.abs(customerLng) <= 180;

  const partnerValid =
    partnerLatitude !== "" &&
    partnerLongitude !== "" &&
    partnerLatitude !== null &&
    partnerLongitude !== null &&
    partnerLatitude !== undefined &&
    partnerLongitude !== undefined &&
    Number.isFinite(partnerLat) &&
    Number.isFinite(partnerLng) &&
    Math.abs(partnerLat) <= 90 &&
    Math.abs(partnerLng) <= 180;

  const stationValid =
    pickupStationLatitude !== "" &&
    pickupStationLongitude !== "" &&
    pickupStationLatitude !== null &&
    pickupStationLongitude !== null &&
    pickupStationLatitude !== undefined &&
    pickupStationLongitude !== undefined &&
    Number.isFinite(stationLat) &&
    Number.isFinite(stationLng) &&
    Math.abs(stationLat) <= 90 &&
    Math.abs(stationLng) <= 180;

  if (!customerValid) {
    return (
      <p className="rounded-lg bg-yellow-500/10 p-3 text-sm text-yellow-300">
        Customer location coordinates are not available.
      </p>
    );
  }

  const positions = [
    [customerLat, customerLng],
    ...(stationValid ? [[stationLat, stationLng]] : []),
    ...(partnerValid ? [[partnerLat, partnerLng]] : []),
  ];

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-white/20">
      <MapContainer
        center={[customerLat, customerLng]}
        zoom={15}
        scrollWheelZoom={true}
        style={{ height: "260px", width: "100%" }}
      >
        <MapResize positions={positions} />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <Marker
          position={[customerLat, customerLng]}
          icon={customerIcon}
        >
          <Popup>
            <strong>Customer Location</strong>
            <br />
            {address || "Delivery destination"}
          </Popup>
        </Marker>

        {stationValid && (
          <Marker position={[stationLat, stationLng]} icon={stationIcon} zIndexOffset={500}>
            <Popup>
              <strong>{pickupStationName || "Selected IndianOil petrol pump"}</strong>
              {pickupStationAddress && <><br />{pickupStationAddress}</>}
            </Popup>
          </Marker>
        )}

        {partnerValid && (
          <>
            <Marker
              position={[partnerLat, partnerLng]}
              icon={partnerIcon}
              zIndexOffset={1000}
            >
              <Popup>
                <strong>Delivery Partner</strong>
                <br />
                {partnerName || "Assigned Partner"}
              </Popup>
            </Marker>

            <Polyline
              positions={[
                [customerLat, customerLng],
                [partnerLat, partnerLng],
              ]}
              pathOptions={{
                color: "#22c55e",
                weight: 5,
                opacity: 1,
                dashArray: "10, 8",
              }}
            />
          </>
        )}
      </MapContainer>

      <div className="flex flex-wrap gap-4 bg-slate-900 p-3 text-sm text-white">
        <span>
          <span className="mr-2 inline-block h-3 w-3 rounded-full bg-red-500"></span>
          Customer
        </span>

        {stationValid && <span><span className="mr-2 inline-block h-3 w-3 rounded-full bg-blue-900"></span>Selected petrol pump</span>}

        <span>
          <span className="mr-2 inline-block h-3 w-3 rounded-full bg-green-500"></span>
          Delivery Partner
        </span>
      </div>
    </div>
  );
}
