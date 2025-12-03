import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { ENABLE_RICH_INPUT, API_BASE } from './config';

// Custom icons
const createIcon = (color, symbol, size = 30) => L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="background-color: ${color}; width: ${size}px; height: ${size}px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: ${size/2.5}px; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">${symbol}</div>`,
  iconSize: [size, size],
  iconAnchor: [size/2, size/2]
});

const createGovIcon = () => L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="background-color: #1f2937; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 20px; border: 3px solid #374151; box-shadow: 0 4px 8px rgba(0,0,0,0.4); border-radius: 8px;">🏛️</div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20]
});

const createDroneIcon = (color, text, size = 35) => L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="display: flex; flex-direction: column; align-items: center;">
    <div style="background-color: ${color}; width: ${size}px; height: ${size}px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: ${size/3}px; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">🚁</div>
    <div style="background-color: rgba(0,0,0,0.8); color: white; padding: 1px 4px; border-radius: 3px; font-size: 8px; margin-top: 2px; white-space: nowrap;">${text}</div>
  </div>`,
  iconSize: [size + 10, size + 15],
  iconAnchor: [(size + 10)/2, size + 15]
});

const icons = {
  sos: createIcon('#ef4444', '!', 25),
  base: createGovIcon(),
  commIdle: createDroneIcon('#3b82f6', 'LoRa'),
  commActive: createDroneIcon('#10b981', 'LoRa'),
  supplyMedical: createIcon('#ef4444', '🚑', 30),
  supplyRescue: createIcon('#f97316', '🆘', 30),
  supplyFood: createIcon('#22c55e', '🍞', 30),
  supplyCrowd: createIcon('#a855f7', '👥', 30),
  supplyDelivered: createIcon('#6b7280', '✓', 30)
};


function AdminDashboard() {
  const [requests, setRequests] = useState([]);
  const [drones, setDrones] = useState({ comms: [], supply: [], base: null });
  const [toasts, setToasts] = useState([]);
  const [lastRequestCount, setLastRequestCount] = useState(0);
  const [lastDeliveredCount, setLastDeliveredCount] = useState(0);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [eventBanner, setEventBanner] = useState(null);
  const [threatDrawerOpen, setThreatDrawerOpen] = useState(false);

  // Haversine distance (km)
  const toRad = (x) => (x * Math.PI) / 180;
  const haversineKm = (a, b) => {
    if (!a || !b) return 0;
    const R = 6371; // km
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };

  // Polling for updates
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [requestsRes, dronesRes] = await Promise.all([
          fetch(`${API_BASE}/requests`),
          fetch(`${API_BASE}/drones`)
        ]);
        
        const newRequests = await requestsRes.json();
        const newDrones = await dronesRes.json();
        
        // Check for new requests
        if (newRequests.length > lastRequestCount) {
          showEventBanner('New SOS request received', 'info');
          setLastRequestCount(newRequests.length);
        }
        
        // Check for new deliveries
        const deliveredCount = newRequests.filter(r => r.status === 'delivered').length;
        if (deliveredCount > lastDeliveredCount) {
          showEventBanner('Supplies delivered successfully', 'success');
          setLastDeliveredCount(deliveredCount);
        }
        // Check for type updates -> silent update (no notifications)
        newRequests.forEach(req => {
          const oldReq = requests.find(r => r.id === req.id);
          if (oldReq && oldReq.type === 'sos' && req.type !== 'sos') {
            // Silent update - admin can see the change in the requests list
          }
        });
        
        setRequests(newRequests);
        setDrones(newDrones);
      } catch (error) {
        console.error('Error fetching data:', error);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, [lastRequestCount, lastDeliveredCount]);

  const showToast = (message, type) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const showEventBanner = (message, type) => {
    setEventBanner({ message, type });
    setTimeout(() => {
      setEventBanner(null);
    }, 5000);
  };

  const handleDeployComms = async () => {
    try {
      const response = await fetch(`${API_BASE}/deploy-comms`, { method: 'POST' });
      if (response.ok) {
        showEventBanner('Communication drones deployed', 'info');
      } else {
        const error = await response.json();
        showEventBanner(error.error || 'Failed to deploy comms', 'error');
      }
    } catch (error) {
      console.error('Error deploying comms:', error);
      showEventBanner('Error deploying communication drones', 'error');
    }
  };

  const handleDispatch = async (requestId, type = null) => {
    try {
      const body = type ? { type } : {};
      const response = await fetch(`${API_BASE}/dispatch/${requestId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (response.ok) {
        const typeText = type ? type.toUpperCase() : 'Supply';
        showEventBanner(`${typeText} drone dispatched`, 'info');
        setSelectedRequest(null);
      } else {
        const error = await response.json();
        showToast(error.error || 'Failed to dispatch', 'error');
      }
    } catch (error) {
      console.error('Error dispatching:', error);
      showToast('Error dispatching supply drone', 'error');
    }
  };

  const handleTypeDispatch = (type) => {
    if (!selectedRequest) {
      showToast('Please select a request first', 'warning');
      return;
    }
    handleDispatch(selectedRequest.id, type);
  };

  const handleReset = async () => {
    try {
      await fetch(`${API_BASE}/reset`, { method: 'POST' });
      setLastRequestCount(0);
      setLastDeliveredCount(0);
      setSelectedRequest(null);
      showEventBanner('Simulation reset', 'info');
    } catch (error) {
      console.error('Error resetting:', error);
    }
  };

  const getMetrics = () => {
    const activeSOS = requests.filter(r => r.status !== 'delivered').length;
    const activeComms = drones.comms.filter(d => d.status === 'active').length;
    const delivered = requests.filter(r => r.status === 'delivered').length;
    
    return { activeSOS, activeComms, delivered };
  };

  const metrics = getMetrics();

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="bg-gray-800 p-4 border-b border-gray-700">
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
      </div>

      {/* Event Banner */}
      {eventBanner && (
        <div className={`p-3 text-center font-medium ${
          eventBanner.type === 'success' ? 'bg-green-600' : 
          eventBanner.type === 'warning' ? 'bg-yellow-600' : 'bg-blue-600'
        }`}>
          {eventBanner.message}
        </div>
      )}

      <div className="flex h-[calc(100vh-80px)]">
        {/* Left Sidebar - Requests List */}
        <div className="w-80 bg-gray-800 p-4 overflow-y-auto">
          <div className="space-y-4">
            {/* Controls */}
            <div className="space-y-2">
              <button
                onClick={handleDeployComms}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white p-2 rounded"
              >
                Deploy Communication Drones
              </button>
              <button
                onClick={handleReset}
                className="w-full bg-red-600 hover:bg-red-700 text-white p-2 rounded"
              >
                Reset Simulation
              </button>
            </div>

            {/* Active Requests */}
            <div>
              <h3 className="text-lg font-semibold mb-2">Active Requests</h3>
              {requests.map(request => (
                <div
                  key={request.id}
                  onClick={() => handleRequestSelect(request)}
                  className={`p-3 rounded mb-2 cursor-pointer transition-colors ${
                    selectedRequest?.id === request.id
                      ? 'bg-blue-600'
                      : 'bg-gray-700 hover:bg-gray-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="font-medium">{request.citizenId}</div>
                    <div className="text-xs text-gray-400">
                      {drones.base && `${haversineKm(drones.base, { lat: request.lat, lng: request.lng }).toFixed(0)}km`}
                    </div>
                  </div>
                  <div className="text-sm text-gray-300">
                    Type: {request.type === 'sos' ? 'SOS (unknown)' : request.type}
                  </div>
                  <div className="text-sm text-gray-300">Status: {request.status}</div>
                  {ENABLE_RICH_INPUT && request.message && (
                    <div className="text-xs text-gray-400 mt-1 truncate">
                      "{request.message.substring(0, 50)}..."
                    </div>
                  )}
                  {ENABLE_RICH_INPUT && request.audioUrl && (
                    <div className="text-xs text-blue-400 mt-1">🎵 Audio</div>
                  )}
                  {request.status === 'pending' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDispatch(request.id);
                      }}
                      className="w-full mt-2 bg-gray-600 hover:bg-gray-500 text-white p-1 rounded text-xs"
                    >
                      Quick Dispatch
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Map */}
        <div className="flex-1 relative">
          <MapContainer
            center={[28.6139, 77.2090]}
            zoom={13}
            className="h-full w-full"
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            
            {/* Base */}
            {drones.base && (
              <Marker position={[drones.base.lat, drones.base.lng]} icon={icons.base}>
                <Popup>{drones.base.name}</Popup>
              </Marker>
            )}
            
            {/* SOS Requests */}
            {requests.map(request => (
              <Marker
                key={request.id}
                position={[request.lat, request.lng]}
                icon={icons.sos}
              >
                <Popup>
                  <div>
                    <strong>{request.citizenId}</strong><br />
                    Type: {request.type === 'sos' ? 'SOS (unknown)' : request.type}<br />
                    Status: {request.status}<br />
                    Lat/Lng: {request.lat.toFixed(4)}, {request.lng.toFixed(4)}<br />
                    {drones.base && (
                      <span>Distance from Base: {haversineKm(drones.base, { lat: request.lat, lng: request.lng }).toFixed(1)} km</span>
                    )}
                    <div className="mt-2">
                      <img
                        src="https://images.unsplash.com/photo-1508182311256-e3f7d50b2d54?w=400&auto=format&fit=crop&q=60"
                        alt="Flood emergency"
                        style={{ width: '220px', height: '120px', objectFit: 'cover', borderRadius: '6px' }}
                      />
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
            
            {/* Communication Drones */}
            {drones.comms.map(drone => (
              <Marker
                key={drone.id}
                position={[drone.position.lat, drone.position.lng]}
                icon={drone.status === 'active' ? icons.commActive : icons.commIdle}
              >
                <Popup>
                  <div>
                    <strong>{drone.id}</strong><br />
                    Type: Communication Drone<br />
                    Status: {drone.status}
                  </div>
                </Popup>
              </Marker>
            ))}
            
            {/* Supply Drones */}
       {/* Supply Drones */}
{drones.supply.map(drone => {
  const getSupplyIcon = (drone) => {
    if (drone.status === 'delivered') return icons.supplyDelivered;
    switch (drone.cargoType) {
      case 'medical': return icons.supplyMedical;
      case 'rescue': return icons.supplyRescue;
      case 'food': return icons.supplyFood;
      case 'crowd': return icons.supplyCrowd;
      default: return icons.supplyMedical;
    }
  };

  return (
    <React.Fragment key={drone.id}>
      <Marker
        position={[drone.position.lat, drone.position.lng]}
        icon={getSupplyIcon(drone)}
      >
        <Popup>
          <div>
            <strong>{drone.id}</strong><br />
            Type: Supply Drone ({drone.cargoType})<br />
            Status: {drone.status}
          </div>
        </Popup>
      </Marker>

      {/* Route line */}
      {drone.target && drone.status === 'en_route' && (
        <Polyline
          positions={[
            [drone.position.lat, drone.position.lng],
            [drone.target.lat, drone.target.lng]
          ]}
          color={drone.cargoType === 'medical' ? '#ef4444' : 
                 drone.cargoType === 'rescue' ? '#f97316' :
                 drone.cargoType === 'food' ? '#22c55e' :
                 drone.cargoType === 'crowd' ? '#a855f7' : '#f59e0b'}
          weight={4}
          opacity={0.7}
          dashArray="5, 10"
        />
      )}
    </React.Fragment>
  );
})}

          </MapContainer>
        </div>

        {/* Threat Drawer */}
        {threatDrawerOpen && selectedRequest && (
          <div className="w-96 bg-gray-800 border-l border-gray-700 p-4 overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">Threat Details</h2>
              <button
                onClick={() => setThreatDrawerOpen(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {/* Header Info */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-semibold">{selectedRequest.citizenId}</h3>
                <span className={`px-2 py-1 rounded text-xs ${
                  selectedRequest.type === 'medical' ? 'bg-red-600' :
                  selectedRequest.type === 'rescue' ? 'bg-orange-600' :
                  selectedRequest.type === 'food' ? 'bg-green-600' :
                  selectedRequest.type === 'crowd' ? 'bg-purple-600' : 'bg-gray-600'
                }`}>
                  {selectedRequest.type === 'sos' ? 'SOS (unknown)' : selectedRequest.type.toUpperCase()}
                </span>
              </div>
              <div className="text-sm text-gray-300 space-y-1">
                <div>Status: {selectedRequest.status}</div>
                <div>Distance: {drones.base && `${haversineKm(drones.base, { lat: selectedRequest.lat, lng: selectedRequest.lng }).toFixed(1)}km`}</div>
                <div>Lat/Lng: {selectedRequest.lat.toFixed(4)}, {selectedRequest.lng.toFixed(4)}</div>
                {selectedRequest.timestamp && (
                  <div>Time: {new Date(selectedRequest.timestamp).toLocaleTimeString()}</div>
                )}
              </div>
            </div>

            {/* Flood Photo */}
            <div className="mb-4">
              <img
                src="https://images.unsplash.com/photo-1508182311256-e3f7d50b2d54?w=400&auto=format&fit=crop&q=60"
                alt="Flood emergency"
                className="w-full h-32 object-cover rounded"
              />
            </div>

            {/* Rich Input Content */}
            {ENABLE_RICH_INPUT && (
              <>
                {selectedRequest.message && (
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold mb-2">Message:</h4>
                    <div className="bg-gray-700 p-3 rounded text-sm">
                      {selectedRequest.message}
                    </div>
                  </div>
                )}

                {selectedRequest.audioUrl && (
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold mb-2">Audio:</h4>
                    <audio controls className="w-full">
                      <source src={`http://localhost:4000${selectedRequest.audioUrl}`} type="audio/webm" />
                      Your browser does not support the audio element.
                    </audio>
                  </div>
                )}
              </>
            )}

            {/* Dispatch Actions */}
            <div className="border-t border-gray-700 pt-4">
              <h4 className="text-sm font-semibold mb-3">Dispatch Supply Drone:</h4>
              <div className="grid grid-cols-2 gap-2">
                {['medical', 'rescue', 'food', 'crowd'].map(type => (
                  <button
                    key={type}
                    onClick={() => handleDispatch(selectedRequest.id, type)}
                    className={`p-3 rounded text-center font-medium capitalize ${
                      type === 'medical' ? 'bg-red-500 hover:bg-red-600' :
                      type === 'rescue' ? 'bg-orange-500 hover:bg-orange-600' :
                      type === 'food' ? 'bg-green-500 hover:bg-green-600' :
                      'bg-purple-500 hover:bg-purple-600'
                    }`}
                  >
                    {type === 'medical' ? '🚑' : type === 'rescue' ? '🆘' : 
                     type === 'food' ? '🍞' : '👥'}<br />
                    {type}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Toasts */}
      <div className="fixed top-20 right-4 space-y-2 z-[1000]">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`p-3 rounded shadow-lg text-white ${
              toast.type === 'success' ? 'bg-green-500' : 
              toast.type === 'error' ? 'bg-red-500' : 'bg-blue-500'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

export default AdminDashboard;
