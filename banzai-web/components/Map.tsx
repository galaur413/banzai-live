'use client';

import { MapContainer, TileLayer, Marker, Popup, Circle } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix default icon issue in Leaflet with Webpack/Next.js
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
    iconUrl: icon.src,
    shadowUrl: iconShadow.src,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

const BANZAI_COORDS: [number, number] = [21.660119, -158.054841];

interface MapProps {
  userLocation?: [number, number] | null;
}

export default function Map({ userLocation }: MapProps) {
  return (
    <div className="w-full h-64 rounded-xl overflow-hidden shadow-inner border border-zinc-800">
      <MapContainer center={BANZAI_COORDS} zoom={16} scrollWheelZoom={false} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {/* Park Location */}
        <Marker position={BANZAI_COORDS}>
          <Popup>Banzai Skatepark</Popup>
        </Marker>
        <Circle center={BANZAI_COORDS} radius={160} pathOptions={{ color: 'blue', fillColor: 'blue', fillOpacity: 0.1 }} />

        {/* User Location */}
        {userLocation && (
           <Marker position={userLocation} opacity={0.7}>
             <Popup>You are here</Popup>
           </Marker>
        )}
      </MapContainer>
    </div>
  );
}
