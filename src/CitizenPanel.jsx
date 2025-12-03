import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { ENABLE_RICH_INPUT, API_BASE } from './config';

function CitizenPanel() {
  const [requests, setRequests] = useState([]);
  const [drones, setDrones] = useState({ comms: [], supply: [], base: null });
  const [myRequest, setMyRequest] = useState(null);
  const [networkActive, setNetworkActive] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [message, setMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [mediaRecorder, setMediaRecorder] = useState(null);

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
        
        setRequests(newRequests);
        setDrones(newDrones);

        // Check if network is active near my request
        if (myRequest) {
          const activeComms = newDrones.comms.filter(d => d.status === 'active');
          const isNetworkActive = activeComms.some(drone => {
            const distance = Math.sqrt(
              Math.pow(drone.position.lat - myRequest.lat, 2) + 
              Math.pow(drone.position.lng - myRequest.lng, 2)
            );
            return distance < 0.02; // Within network range
          });
          setNetworkActive(isNetworkActive);

          // Check if supplies arrived
          const updatedRequest = newRequests.find(r => r.id === myRequest.id);
          if (updatedRequest && updatedRequest.status === 'delivered' && myRequest.status !== 'delivered') {
            showToast('Supplies arrived!', 'success');
            setMyRequest(updatedRequest);
          } else if (updatedRequest) {
            setMyRequest(updatedRequest);
          }
        }
      } catch (error) {
        console.error('Error fetching data:', error);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, [myRequest]);

  const showToast = (message, type) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const handleSOS = async () => {
    try {
      // Generate random location 100-150km from Delhi base (28.6139, 77.2090)
      const baseLat = 28.6139;
      const baseLng = 77.2090;
      
      // Generate random bearing (0-360 degrees) and distance (100-150 km)
      const bearing = Math.random() * 360;
      const distance = 100 + Math.random() * 50; // 100-150 km
      
      // Convert to lat/lng offset (rough approximation: 1 degree ≈ 111 km)
      const distanceDeg = distance / 111;
      const bearingRad = bearing * Math.PI / 180;
      
      const randomLat = baseLat + distanceDeg * Math.cos(bearingRad);
      const randomLng = baseLng + distanceDeg * Math.sin(bearingRad);

      const response = await fetch(`${API_BASE}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          citizenId: `citizen-${Math.floor(Math.random() * 1000)}`,
          type: 'sos',
          lat: randomLat,
          lng: randomLng
        })
      });
      
      if (response.ok) {
        const newRequest = await response.json();
        setMyRequest(newRequest);
        showToast('SOS signal sent! Waiting for network...', 'info');
      } else {
        const error = await response.json();
        showToast(error.error || 'Failed to send SOS', 'error');
      }
    } catch (error) {
      console.error('Error sending SOS:', error);
      showToast('Failed to send SOS', 'error');
    }
  };

  const handleNeedSelection = async (type) => {
    if (!myRequest) return;

    try {
      const response = await fetch(`${API_BASE}/requests/${myRequest.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type })
      });
      
      if (response.ok) {
        const updatedRequest = await response.json();
        setMyRequest(updatedRequest);
        showToast(`${type.charAt(0).toUpperCase() + type.slice(1)} request sent to admin`, 'info');
      }
    } catch (error) {
      console.error('Error updating request:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-gray-800 rounded-lg p-6 shadow-xl">
        <h1 className="text-2xl font-bold text-center mb-6">Emergency Device</h1>
        
        {!myRequest ? (
          // Stage 1: SOS Button Only
          <div className="text-center">
            <p className="text-gray-300 mb-6">Press the button below if you need emergency assistance</p>
            <button
              onClick={handleSOS}
              className="w-full bg-red-600 hover:bg-red-700 text-white p-6 rounded-lg text-xl font-bold shadow-lg transform hover:scale-105 transition-transform"
            >
              🆘 SEND SOS
            </button>
          </div>
        ) : !networkActive ? (
          // Stage 2: Waiting for Network
          <div className="text-center">
            <div className="mb-4">
              <div className="rounded-full h-12 w-12 bg-blue-600 mx-auto flex items-center justify-center text-white text-xl">i</div>
            </div>
            <MapContainer center={[51.505, -0.09]} zoom={13} style={{ height: 200, width: 200 }}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
            </MapContainer>
            <div className="mt-4 p-3 bg-gray-700 rounded">
              <p className="text-xs text-gray-400">Request ID: {myRequest.id}</p>
              <p className="text-xs text-gray-400">Status: {myRequest.status}</p>
            </div>
          </div>
        ) : myRequest.type === 'sos' ? (
          // Stage 3: Network Active - Choose Need Type
          <div>
            <div className="text-center mb-6">
              <div className="w-4 h-4 bg-green-500 rounded-full mx-auto mb-2"></div>
              <p className="text-green-400 mb-2">Emergency Network Active</p>
              <p className="text-gray-300 text-sm">Select your emergency type:</p>
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => handleNeedSelection('medical')}
                className="bg-red-500 hover:bg-red-600 text-white p-4 rounded-lg text-center font-medium"
              >
                🚑<br />Medical
              </button>
              <button
                onClick={() => handleNeedSelection('rescue')}
                className="bg-orange-500 hover:bg-orange-600 text-white p-4 rounded-lg text-center font-medium"
              >
                🆘<br />Rescue
              </button>
              <button
                onClick={() => handleNeedSelection('food')}
                className="bg-green-500 hover:bg-green-600 text-white p-4 rounded-lg text-center font-medium"
              >
                🍞<br />Food
              </button>
              <button
                onClick={() => handleNeedSelection('crowd')}
                className="bg-purple-500 hover:bg-purple-600 text-white p-4 rounded-lg text-center font-medium"
              >
                👥<br />Crowd
              </button>
            </div>
          </div>
        ) : (
          // Stage 4: Request Submitted - Waiting for Supplies
          <div className="text-center">
            <div className="mb-4">
              {myRequest.status === 'delivered' ? (
                <div className="w-12 h-12 bg-green-500 rounded-full mx-auto flex items-center justify-center">
                  <span className="text-2xl">✓</span>
                </div>
              ) : (
                <div className="w-12 h-12 bg-blue-500 rounded-full mx-auto flex items-center justify-center">
                  <span className="text-2xl">📦</span>
                </div>
              )}
            </div>
            
            <p className="text-blue-400 mb-2 capitalize">{myRequest.type} Request Sent</p>
            <p className="text-gray-300 text-sm mb-4">
              {myRequest.status === 'delivered' 
                ? 'Supplies have been delivered!' 
                : myRequest.status === 'en_route'
                ? 'Supply drone is on the way...'
                : 'Waiting for admin to dispatch supplies...'}
            </p>
            
            <div className="p-3 bg-gray-700 rounded">
              <p className="text-xs text-gray-400">Request ID: {myRequest.id}</p>
              <p className="text-xs text-gray-400">Status: {myRequest.status}</p>
              <p className="text-xs text-gray-400">Type: {myRequest.type}</p>
            </div>

            {myRequest.status === 'delivered' && (
              <button
                onClick={() => {
                  setMyRequest(null);
                  setNetworkActive(false);
                }}
                className="mt-4 w-full bg-gray-600 hover:bg-gray-700 text-white p-2 rounded text-sm"
              >
                New Emergency
              </button>
            )}
          </div>
        )}
      </div>

      {/* Toasts */}
      <div className="fixed top-4 right-4 space-y-2 z-50">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`p-3 rounded shadow-lg text-white ${
              toast.type === 'success' ? 'bg-green-500' : 'bg-blue-500'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

export default CitizenPanel;
