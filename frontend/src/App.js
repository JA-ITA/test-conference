import React, { useState, useEffect } from "react";
import "./App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Set up axios defaults
axios.defaults.headers.common['Content-Type'] = 'application/json';

// Auth Context
const AuthContext = React.createContext();

// Auth Provider Component
const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initializeAuth = async () => {
      const storedToken = localStorage.getItem('token');
      if (storedToken) {
        setToken(storedToken);
        axios.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
        try {
          const response = await axios.get(`${API}/auth/me`);
          setUser(response.data);
        } catch (error) {
          console.error('Token validation failed:', error);
          localStorage.removeItem('token');
          setToken(null);
          setUser(null);
          delete axios.defaults.headers.common['Authorization'];
        }
      }
      setLoading(false);
    };

    initializeAuth();
  }, []);

  const login = async (email, password) => {
    try {
      console.log('Attempting login for:', email);
      const response = await axios.post(`${API}/auth/login`, { email, password });
      console.log('Login response:', response.data);
      
      const { access_token, user: userData } = response.data;
      
      // Set token first
      localStorage.setItem('token', access_token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      
      // Then set state
      setToken(access_token);
      setUser(userData);
      
      console.log('Login successful, user set:', userData);
      return { success: true, user: userData };
    } catch (error) {
      console.error('Login failed:', error);
      return { 
        success: false, 
        error: error.response?.data?.detail || 'Login failed' 
      };
    }
  };

  const register = async (email, password, fullName) => {
    try {
      const response = await axios.post(`${API}/auth/register`, {
        email,
        password,
        full_name: fullName
      });
      const { access_token, user: userData } = response.data;
      
      localStorage.setItem('token', access_token);
      setToken(access_token);
      setUser(userData);
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      
      return { success: true, user: userData };
    } catch (error) {
      return { 
        success: false, 
        error: error.response?.data?.detail || 'Registration failed' 
      };
    }
  };

  const logout = async () => {
    try {
      await axios.post(`${API}/auth/logout`);
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      setToken(null);
      setUser(null);
      delete axios.defaults.headers.common['Authorization'];
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    try {
      await axios.post(`${API}/auth/change-password`, {
        current_password: currentPassword,
        new_password: newPassword
      });
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error.response?.data?.detail || 'Password change failed' 
      };
    }
  };

  const value = {
    user,
    token,
    login,
    register,
    logout,
    changePassword,
    loading,
    isAuthenticated: !!user && !!token,
    isAdmin: user?.role === 'admin'
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// Custom hook to use auth context
const useAuth = () => {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  
  console.log('ProtectedRoute - loading:', loading, 'isAuthenticated:', isAuthenticated, 'user:', user);
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }
  
  if (!isAuthenticated) {
    console.log('Not authenticated, redirecting to login');
    return <Navigate to="/login" replace />;
  }
  
  console.log('Authenticated, rendering children');
  return children;
};

// Admin Route Component
const AdminRoute = ({ children }) => {
  const { isAdmin, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }
  
  return isAdmin ? children : <Navigate to="/dashboard" />;
};

// Login Component
const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, isAuthenticated } = useAuth();

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      window.location.href = '/dashboard';
    }
  }, [isAuthenticated]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    console.log('Login form submitted');
    const result = await login(email, password);
    console.log('Login result:', result);
    
    if (!result.success) {
      setError(result.error);
      setLoading(false);
    } else {
      console.log('Login successful, redirecting...');
      // Force a page redirect to ensure proper navigation
      window.location.href = '/dashboard';
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Conference Room Booking System
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            Sign in to your account
          </p>
        </div>
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}
          <div className="rounded-md shadow-sm -space-y-px">
            <div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="Email address"
              />
            </div>
            <div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="Password"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
          
          <div className="text-center">
            <p className="text-sm text-gray-600">
              Demo credentials: admin@company.com / admin123
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};

// Enhanced Dashboard Component
const Dashboard = () => {
  const { user, logout, isAdmin } = useAuth();
  const [stats, setStats] = useState({});
  const [recentMeetings, setRecentMeetings] = useState([]);
  const [locations, setLocations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [statsRes, recentMeetingsRes, locationsRes, roomsRes, equipmentRes] = await Promise.all([
        axios.get(`${API}/dashboard/stats`),
        axios.get(`${API}/dashboard/recent-meetings`),
        axios.get(`${API}/locations`),
        axios.get(`${API}/rooms`),
        axios.get(`${API}/equipment`)
      ]);

      setStats(statsRes.data);
      setRecentMeetings(recentMeetingsRes.data);
      setLocations(locationsRes.data);
      setRooms(roomsRes.data);
      setEquipment(equipmentRes.data);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ title, value, color = "blue", icon }) => (
    <div className={`bg-white p-6 rounded-lg shadow border-l-4 border-${color}-500`}>
      <div className="flex items-center">
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-700">{title}</h3>
          <p className={`text-2xl font-bold text-${color}-600`}>{value || 0}</p>
        </div>
        {icon && <div className="text-3xl text-gray-400">{icon}</div>}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navigation */}
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Conference Room Booking System</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-gray-700">Welcome, {user?.full_name}</span>
              <span className={`px-2 py-1 rounded text-xs font-medium ${
                user?.role === 'admin' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
              }`}>
                {user?.role}
              </span>
              <button
                onClick={() => setActiveTab('profile')}
                className="text-indigo-600 hover:text-indigo-800 text-sm font-medium"
              >
                Profile
              </button>
              <button
                onClick={logout}
                className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Tab Navigation */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto">
          <nav className="flex space-x-8">
            {[
              'dashboard', 
              'meetings', 
              'book-meeting', 
              'my-meetings', 
              'calendar',
              ...(isAdmin ? ['admin', 'audit-logs'] : [])
            ].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-4 px-1 border-b-2 font-medium text-sm capitalize ${
                  activeTab === tab
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.replace('-', ' ')}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto py-6 px-4">
        {activeTab === 'dashboard' && (
          <DashboardContent stats={stats} recentMeetings={recentMeetings} />
        )}

        {activeTab === 'meetings' && (
          <AllMeetingsView onDataUpdated={fetchDashboardData} />
        )}

        {activeTab === 'book-meeting' && (
          <BookMeetingForm 
            locations={locations} 
            rooms={rooms} 
            equipment={equipment}
            onMeetingCreated={fetchDashboardData}
          />
        )}

        {activeTab === 'my-meetings' && (
          <MyMeetingsView onDataUpdated={fetchDashboardData} />
        )}

        {activeTab === 'calendar' && (
          <CalendarView />
        )}

        {activeTab === 'profile' && (
          <ProfileSettings />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminPanel onDataUpdated={fetchDashboardData} />
        )}

        {activeTab === 'audit-logs' && isAdmin && (
          <AuditLogsView />
        )}
      </div>
    </div>
  );
};

// Dashboard Content Component
const DashboardContent = ({ stats, recentMeetings }) => {
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Dashboard</h2>
      
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard title="Total Locations" value={stats.total_locations} color="green" icon="🏢" />
        <StatCard title="Total Rooms" value={stats.total_rooms} color="blue" icon="🏠" />
        <StatCard title="My Meetings" value={stats.total_meetings} color="purple" icon="📅" />
        <StatCard title="Today's Meetings" value={stats.todays_meetings} color="orange" icon="📋" />
      </div>

      {/* Additional Admin Stats */}
      {stats.total_users && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <StatCard title="Total Users" value={stats.total_users} color="indigo" icon="👥" />
          <StatCard title="Active Meetings" value={stats.active_meetings} color="red" icon="🔴" />
          <StatCard title="Pending Meetings" value={stats.pending_meetings} color="yellow" icon="⏳" />
        </div>
      )}

      {/* Recent Meetings */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b">
          <h3 className="text-lg font-semibold">Recent Meetings</h3>
        </div>
        <div className="p-6">
          {recentMeetings.length === 0 ? (
            <p className="text-gray-500">No meetings found.</p>
          ) : (
            <div className="space-y-4">
              {recentMeetings.slice(0, 5).map((meeting) => (
                <div key={meeting.id} className="border-l-4 border-blue-500 pl-4 py-3 bg-gray-50 rounded">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900">{meeting.title}</h4>
                      <p className="text-sm text-gray-600 mt-1">
                        Organized by: {meeting.organizer_name}
                      </p>
                      <p className="text-sm text-gray-600">
                        📅 {new Date(meeting.start_time).toLocaleDateString()} - 
                        🕐 {new Date(meeting.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} to 
                        {new Date(meeting.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </p>
                      <p className="text-sm text-gray-600">
                        📍 {meeting.room_name}, {meeting.location_name}
                      </p>
                      {meeting.invitees && meeting.invitees.length > 0 && (
                        <p className="text-sm text-gray-600">
                          👥 {meeting.invitees.length} invitees
                        </p>
                      )}
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                      meeting.status === 'confirmed' ? 'bg-green-100 text-green-800' : 
                      meeting.status === 'cancelled' ? 'bg-red-100 text-red-800' : 
                      'bg-yellow-100 text-yellow-800'
                    }`}>
                      {meeting.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Enhanced Book Meeting Form Component
const BookMeetingForm = ({ locations, rooms, equipment, onMeetingCreated }) => {
  const [formData, setFormData] = useState({
    location_id: '',
    room_id: '',
    title: '',
    description: '',
    notes: '',
    start_time: '',
    end_time: '',
    invitees: [],
    catering_requests: [],
    equipment_requests: []
  });
  const [newInvitee, setNewInvitee] = useState({ email: '', name: '' });
  const [availableRooms, setAvailableRooms] = useState([]);
  const [availableEquipment, setAvailableEquipment] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [roomAvailability, setRoomAvailability] = useState(null);

  useEffect(() => {
    if (formData.location_id) {
      setAvailableRooms(rooms.filter(room => room.location_id === formData.location_id && room.is_active));
      setAvailableEquipment(equipment.filter(eq => eq.location_id === formData.location_id));
      setFormData(prev => ({ ...prev, room_id: '' })); // Reset room selection
    }
  }, [formData.location_id, rooms, equipment]);

  const checkRoomAvailability = async () => {
    if (!formData.room_id || !formData.start_time || !formData.end_time) return;
    
    try {
      const response = await axios.get(`${API}/rooms/${formData.room_id}/availability`, {
        params: {
          start_date: formData.start_time,
          end_date: formData.end_time
        }
      });
      setRoomAvailability(response.data);
    } catch (error) {
      console.error('Error checking availability:', error);
    }
  };

  useEffect(() => {
    if (formData.room_id && formData.start_time && formData.end_time) {
      checkRoomAvailability();
    }
  }, [formData.room_id, formData.start_time, formData.end_time]);

  const addInvitee = () => {
    if (newInvitee.email && !formData.invitees.find(inv => inv.email === newInvitee.email)) {
      setFormData({
        ...formData,
        invitees: [...formData.invitees, { ...newInvitee, rsvp_status: 'pending' }]
      });
      setNewInvitee({ email: '', name: '' });
    }
  };

  const removeInvitee = (email) => {
    setFormData({
      ...formData,
      invitees: formData.invitees.filter(inv => inv.email !== email)
    });
  };

  const handleCateringChange = (type, quantity, notes = '') => {
    const existing = formData.catering_requests.find(req => req.item_type === type);
    if (existing) {
      if (quantity === 0) {
        setFormData({
          ...formData,
          catering_requests: formData.catering_requests.filter(req => req.item_type !== type)
        });
      } else {
        setFormData({
          ...formData,
          catering_requests: formData.catering_requests.map(req =>
            req.item_type === type ? { ...req, quantity, notes } : req
          )
        });
      }
    } else if (quantity > 0) {
      setFormData({
        ...formData,
        catering_requests: [...formData.catering_requests, { item_type: type, quantity, notes }]
      });
    }
  };

  const handleEquipmentChange = (equipmentId, quantity) => {
    const existing = formData.equipment_requests.find(req => req.equipment_id === equipmentId);
    if (existing) {
      if (quantity === 0) {
        setFormData({
          ...formData,
          equipment_requests: formData.equipment_requests.filter(req => req.equipment_id !== equipmentId)
        });
      } else {
        setFormData({
          ...formData,
          equipment_requests: formData.equipment_requests.map(req =>
            req.equipment_id === equipmentId ? { ...req, quantity } : req
          )
        });
      }
    } else if (quantity > 0) {
      setFormData({
        ...formData,
        equipment_requests: [...formData.equipment_requests, { equipment_id: equipmentId, quantity }]
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await axios.post(`${API}/meetings`, {
        title: formData.title,
        description: formData.description,
        notes: formData.notes,
        room_id: formData.room_id,
        start_time: new Date(formData.start_time).toISOString(),
        end_time: new Date(formData.end_time).toISOString(),
        invitees: formData.invitees,
        catering_requests: formData.catering_requests,
        equipment_requests: formData.equipment_requests
      });

      setSuccess('Meeting created successfully! Invitations will be sent to all attendees.');
      setFormData({
        location_id: '',
        room_id: '',
        title: '',
        description: '',
        notes: '',
        start_time: '',
        end_time: '',
        invitees: [],
        catering_requests: [],
        equipment_requests: []
      });
      setRoomAvailability(null);
      onMeetingCreated();
    } catch (error) {
      setError(error.response?.data?.detail || 'Failed to create meeting');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Book a Meeting</h2>
      <div className="bg-white rounded-lg shadow p-6">
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Meeting Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Meeting Title *</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
                placeholder="e.g., Weekly Team Standup"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Location *</label>
              <select
                value={formData.location_id}
                onChange={(e) => setFormData({ ...formData, location_id: e.target.value })}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              >
                <option value="">Select Location</option>
                {locations.filter(loc => loc.is_active).map(location => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Room *</label>
              <select
                value={formData.room_id}
                onChange={(e) => setFormData({ ...formData, room_id: e.target.value })}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
                disabled={!formData.location_id}
              >
                <option value="">Select Room</option>
                {availableRooms.map(room => (
                  <option key={room.id} value={room.id}>
                    {room.name} (Capacity: {room.capacity})
                  </option>
                ))}
              </select>
            </div>

            <div>
              {roomAvailability && (
                <div className={`p-3 rounded-md ${roomAvailability.is_available ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                  <p className={`text-sm font-medium ${roomAvailability.is_available ? 'text-green-800' : 'text-red-800'}`}>
                    {roomAvailability.is_available ? '✅ Room Available' : '❌ Room Unavailable'}
                  </p>
                  {!roomAvailability.is_available && roomAvailability.conflicts.length > 0 && (
                    <div className="mt-2 text-xs text-red-600">
                      Conflicts with: {roomAvailability.conflicts.map(c => c.title).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              rows="3"
              placeholder="Brief description of the meeting"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Meeting Notes/Agenda</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              rows="4"
              placeholder="Meeting agenda, notes, or special instructions"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Start Time *</label>
              <input
                type="datetime-local"
                value={formData.start_time}
                onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">End Time *</label>
              <input
                type="datetime-local"
                value={formData.end_time}
                onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
            </div>
          </div>

          {/* Invitees Section */}
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-4">Meeting Invitees</h3>
            <div className="space-y-4">
              <div className="flex gap-4">
                <input
                  type="email"
                  placeholder="Email address"
                  value={newInvitee.email}
                  onChange={(e) => setNewInvitee({ ...newInvitee, email: e.target.value })}
                  className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                />
                <input
                  type="text"
                  placeholder="Name (optional)"
                  value={newInvitee.name}
                  onChange={(e) => setNewInvitee({ ...newInvitee, name: e.target.value })}
                  className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={addInvitee}
                  className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700"
                >
                  Add
                </button>
              </div>
              
              {formData.invitees.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-medium text-gray-700">Invited Attendees:</h4>
                  {formData.invitees.map((invitee, index) => (
                    <div key={index} className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded">
                      <span className="text-sm">
                        {invitee.name ? `${invitee.name} (${invitee.email})` : invitee.email}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeInvitee(invitee.email)}
                        className="text-red-600 hover:text-red-800 text-sm"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Catering Requests */}
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-4">Catering Requests</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {['coffee_break', 'lunch', 'supper'].map(type => (
                <div key={type} className="border rounded-md p-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2 capitalize">
                    {type.replace('_', ' ')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Number of people"
                    onChange={(e) => handleCateringChange(type, parseInt(e.target.value) || 0)}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Equipment Requests */}
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-4">Equipment Requests</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {availableEquipment.map(eq => (
                <div key={eq.id} className="border rounded-md p-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {eq.name} (Available: {eq.quantity_available})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={eq.quantity_available}
                    placeholder="Quantity needed"
                    onChange={(e) => handleEquipmentChange(eq.id, parseInt(e.target.value) || 0)}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || (roomAvailability && !roomAvailability.is_available)}
              className="bg-indigo-600 text-white px-6 py-2 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Creating Meeting...' : 'Book Meeting'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// All Meetings View Component
const AllMeetingsView = ({ onDataUpdated }) => {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRoom, setFilterRoom] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [rooms, setRooms] = useState([]);

  useEffect(() => {
    fetchMeetings();
    fetchRooms();
  }, []);

  const fetchMeetings = async () => {
    try {
      const params = {};
      if (searchTerm) params.search = searchTerm;
      if (filterRoom) params.room_id = filterRoom;
      if (filterDate) {
        params.start_date = filterDate + 'T00:00:00';
        params.end_date = filterDate + 'T23:59:59';
      }

      const response = await axios.get(`${API}/meetings`, { params });
      setMeetings(response.data);
    } catch (error) {
      console.error('Error fetching meetings:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchRooms = async () => {
    try {
      const response = await axios.get(`${API}/rooms`);
      setRooms(response.data);
    } catch (error) {
      console.error('Error fetching rooms:', error);
    }
  };

  useEffect(() => {
    fetchMeetings();
  }, [searchTerm, filterRoom, filterDate]);

  if (loading) {
    return <div className="text-center">Loading meetings...</div>;
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">All Meetings</h2>
      
      {/* Search and Filter */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Search</label>
            <input
              type="text"
              placeholder="Search by title, organizer..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Room</label>
            <select
              value={filterRoom}
              onChange={(e) => setFilterRoom(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="">All Rooms</option>
              {rooms.map(room => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Meetings List */}
      <div className="bg-white rounded-lg shadow">
        {meetings.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            No meetings found matching your criteria.
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {meetings.map(meeting => (
              <MeetingCard 
                key={meeting.id} 
                meeting={meeting} 
                onUpdated={onDataUpdated}
                showActions={true}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// My Meetings View Component
const MyMeetingsView = ({ onDataUpdated }) => {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMyMeetings();
  }, []);

  const fetchMyMeetings = async () => {
    try {
      const response = await axios.get(`${API}/meetings`);
      setMeetings(response.data);
    } catch (error) {
      console.error('Error fetching meetings:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center">Loading your meetings...</div>;
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">My Meetings</h2>
      <div className="bg-white rounded-lg shadow">
        {meetings.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            No meetings found. <button className="text-indigo-600 hover:underline">Create your first meeting</button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {meetings.map(meeting => (
              <MeetingCard 
                key={meeting.id} 
                meeting={meeting} 
                onUpdated={onDataUpdated}
                showActions={true}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Meeting Card Component
const MeetingCard = ({ meeting, onUpdated, showActions = false }) => {
  const { isAdmin, user } = useAuth();
  
  const canEdit = isAdmin || meeting.organizer_id === user?.id;

  const handleCancel = async () => {
    if (window.confirm('Are you sure you want to cancel this meeting?')) {
      try {
        await axios.delete(`${API}/meetings/${meeting.id}`);
        if (onUpdated) onUpdated();
      } catch (error) {
        alert('Failed to cancel meeting');
      }
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'confirmed': return 'bg-green-100 text-green-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      case 'rescheduled': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <h3 className="text-lg font-medium text-gray-900">{meeting.title}</h3>
          <p className="text-sm text-gray-600 mt-1">Organized by: {meeting.organizer_name}</p>
          {meeting.description && (
            <p className="text-sm text-gray-600 mt-1">{meeting.description}</p>
          )}
          <div className="mt-2 text-sm text-gray-500 space-y-1">
            <p>📅 {new Date(meeting.start_time).toLocaleDateString()}</p>
            <p>🕐 {new Date(meeting.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(meeting.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
            {meeting.room_name && (
              <p>📍 {meeting.room_name}{meeting.location_name && `, ${meeting.location_name}`}</p>
            )}
            {meeting.invitees && meeting.invitees.length > 0 && (
              <p>👥 {meeting.invitees.length} invitees: {meeting.invitees.map(inv => inv.name || inv.email).join(', ')}</p>
            )}
            {meeting.notes && (
              <p>📝 {meeting.notes}</p>
            )}
            {meeting.catering_requests && meeting.catering_requests.length > 0 && (
              <p>🍽️ Catering: {meeting.catering_requests.map(req => `${req.item_type} (${req.quantity})`).join(', ')}</p>
            )}
            {meeting.equipment_requests && meeting.equipment_requests.length > 0 && (
              <p>🖥️ Equipment: {meeting.equipment_requests.length} items requested</p>
            )}
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(meeting.status)}`}>
            {meeting.status}
          </span>
          {showActions && canEdit && meeting.status === 'confirmed' && (
            <div className="flex space-x-2">
              <button
                onClick={handleCancel}
                className="text-red-600 hover:text-red-800 text-sm font-medium"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Calendar View Component (placeholder)
const CalendarView = () => {
  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Calendar View</h2>
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center text-gray-500">
          <p className="text-lg mb-4">📅 Calendar View</p>
          <p>Advanced calendar view coming soon!</p>
          <p className="text-sm mt-2">This will include day/week/month views with color-coded meetings.</p>
        </div>
      </div>
    </div>
  );
};

// Profile Settings Component
const ProfileSettings = () => {
  const { user, changePassword } = useAuth();
  const [passwords, setPasswords] = useState({
    current: '',
    new: '',
    confirm: ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');

    if (passwords.new !== passwords.confirm) {
      setError('New passwords do not match');
      setLoading(false);
      return;
    }

    const result = await changePassword(passwords.current, passwords.new);
    if (result.success) {
      setMessage('Password changed successfully');
      setPasswords({ current: '', new: '', confirm: '' });
    } else {
      setError(result.error);
    }
    setLoading(false);
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Profile Settings</h2>
      
      {/* User Info */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h3 className="text-lg font-semibold mb-4">User Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Full Name</label>
            <p className="mt-1 text-sm text-gray-900">{user?.full_name}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <p className="mt-1 text-sm text-gray-900">{user?.email}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Role</label>
            <p className="mt-1 text-sm text-gray-900 capitalize">{user?.role}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Last Login</label>
            <p className="mt-1 text-sm text-gray-900">
              {user?.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}
            </p>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">Change Password</h3>
        
        {message && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
            {message}
          </div>
        )}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Current Password</label>
            <input
              type="password"
              value={passwords.current}
              onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">New Password</label>
            <input
              type="password"
              value={passwords.new}
              onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              minLength="6"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Confirm New Password</label>
            <input
              type="password"
              value={passwords.confirm}
              onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              minLength="6"
              required
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={loading}
              className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Changing...' : 'Change Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Admin Panel Component (Enhanced)
const AdminPanel = ({ onDataUpdated }) => {
  const [activeAdminTab, setActiveAdminTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [adminLoading, setAdminLoading] = useState(true);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    try {
      const [usersRes, locationsRes, roomsRes] = await Promise.all([
        axios.get(`${API}/users`),
        axios.get(`${API}/locations?include_inactive=true`),
        axios.get(`${API}/rooms?include_inactive=true`)
      ]);
      setUsers(usersRes.data);
      setLocations(locationsRes.data);
      setRooms(roomsRes.data);
    } catch (error) {
      console.error('Error fetching admin data:', error);
    } finally {
      setAdminLoading(false);
    }
  };

  if (adminLoading) {
    return <div className="text-center">Loading admin panel...</div>;
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Admin Panel</h2>
      
      {/* Admin Tab Navigation */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {['users', 'locations', 'rooms', 'notifications'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveAdminTab(tab)}
              className={`py-2 px-1 border-b-2 font-medium text-sm capitalize ${
                activeAdminTab === tab
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>
      </div>

      {activeAdminTab === 'users' && (
        <AdminUsersPanel users={users} onUpdated={fetchAdminData} />
      )}

      {activeAdminTab === 'locations' && (
        <AdminLocationsPanel locations={locations} onUpdated={fetchAdminData} />
      )}

      {activeAdminTab === 'rooms' && (
        <AdminRoomsPanel rooms={rooms} locations={locations} onUpdated={fetchAdminData} />
      )}

      {activeAdminTab === 'notifications' && (
        <AdminNotificationsPanel />
      )}
    </div>
  );
};

// Admin Users Panel Component
const AdminUsersPanel = ({ users, onUpdated }) => {
  const handleToggleUser = async (userId, isActive) => {
    try {
      await axios.put(`${API}/users/${userId}`, { is_active: !isActive });
      onUpdated();
    } catch (error) {
      alert('Failed to update user status');
    }
  };

  const handleResetPassword = async (userId) => {
    const newPassword = prompt('Enter new password for user:');
    if (newPassword && newPassword.length >= 6) {
      try {
        await axios.post(`${API}/auth/admin-reset-password`, {
          user_id: userId,
          new_password: newPassword
        });
        alert('Password reset successfully');
      } catch (error) {
        alert('Failed to reset password');
      }
    }
  };

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="px-6 py-4 border-b">
        <h3 className="text-lg font-semibold">User Management</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Login</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.map(user => (
              <tr key={user.id}>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div>
                    <div className="text-sm font-medium text-gray-900">{user.full_name}</div>
                    <div className="text-sm text-gray-500">{user.email}</div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    user.role === 'admin' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {user.role}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    user.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                  }`}>
                    {user.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {user.last_login ? new Date(user.last_login).toLocaleDateString() : 'Never'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                  <button
                    onClick={() => handleToggleUser(user.id, user.is_active)}
                    className={`${user.is_active ? 'text-red-600 hover:text-red-900' : 'text-green-600 hover:text-green-900'}`}
                  >
                    {user.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    onClick={() => handleResetPassword(user.id)}
                    className="text-indigo-600 hover:text-indigo-900"
                  >
                    Reset Password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Admin Locations Panel Component
const AdminLocationsPanel = ({ locations, onUpdated }) => {
  const [newLocation, setNewLocation] = useState({ name: '', address: '', description: '' });
  const [showForm, setShowForm] = useState(false);

  const handleCreateLocation = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/locations`, newLocation);
      setNewLocation({ name: '', address: '', description: '' });
      setShowForm(false);
      onUpdated();
    } catch (error) {
      alert('Failed to create location');
    }
  };

  const handleToggleLocation = async (locationId, isActive) => {
    try {
      await axios.put(`${API}/locations/${locationId}`, { is_active: !isActive });
      onUpdated();
    } catch (error) {
      alert('Failed to update location status');
    }
  };

  return (
    <div className="space-y-6">
      {/* Add New Location */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Location Management</h3>
          <button
            onClick={() => setShowForm(!showForm)}
            className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700"
          >
            {showForm ? 'Cancel' : 'Add Location'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreateLocation} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="Location Name"
                value={newLocation.name}
                onChange={(e) => setNewLocation({ ...newLocation, name: e.target.value })}
                className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
              <input
                type="text"
                placeholder="Address"
                value={newLocation.address}
                onChange={(e) => setNewLocation({ ...newLocation, address: e.target.value })}
                className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
            </div>
            <textarea
              placeholder="Description (optional)"
              value={newLocation.description}
              onChange={(e) => setNewLocation({ ...newLocation, description: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              rows="3"
            />
            <button
              type="submit"
              className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700"
            >
              Create Location
            </button>
          </form>
        )}
      </div>

      {/* Locations List */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b">
          <h3 className="text-lg font-semibold">Existing Locations</h3>
        </div>
        <div className="divide-y divide-gray-200">
          {locations.map(location => (
            <div key={location.id} className="p-6">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <h4 className="font-medium text-gray-900">{location.name}</h4>
                  <p className="text-sm text-gray-600 mt-1">{location.address}</p>
                  {location.description && (
                    <p className="text-sm text-gray-500 mt-2">{location.description}</p>
                  )}
                </div>
                <div className="flex items-center space-x-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    location.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                  }`}>
                    {location.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    onClick={() => handleToggleLocation(location.id, location.is_active)}
                    className={`text-sm font-medium ${
                      location.is_active ? 'text-red-600 hover:text-red-800' : 'text-green-600 hover:text-green-800'
                    }`}
                  >
                    {location.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// Admin Rooms Panel Component
const AdminRoomsPanel = ({ rooms, locations, onUpdated }) => {
  const [newRoom, setNewRoom] = useState({
    name: '',
    location_id: '',
    capacity: '',
    description: '',
    features: [],
    equipment: []
  });
  const [showForm, setShowForm] = useState(false);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/rooms`, {
        ...newRoom,
        capacity: parseInt(newRoom.capacity)
      });
      setNewRoom({
        name: '',
        location_id: '',
        capacity: '',
        description: '',
        features: [],
        equipment: []
      });
      setShowForm(false);
      onUpdated();
    } catch (error) {
      alert('Failed to create room');
    }
  };

  const handleToggleRoom = async (roomId, isActive) => {
    try {
      await axios.put(`${API}/rooms/${roomId}`, { is_active: !isActive });
      onUpdated();
    } catch (error) {
      alert('Failed to update room status');
    }
  };

  return (
    <div className="space-y-6">
      {/* Add New Room */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Room Management</h3>
          <button
            onClick={() => setShowForm(!showForm)}
            className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700"
          >
            {showForm ? 'Cancel' : 'Add Room'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <input
                type="text"
                placeholder="Room Name"
                value={newRoom.name}
                onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
              <select
                value={newRoom.location_id}
                onChange={(e) => setNewRoom({ ...newRoom, location_id: e.target.value })}
                className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              >
                <option value="">Select Location</option>
                {locations.filter(loc => loc.is_active).map(location => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </select>
              <input
                type="number"
                placeholder="Capacity"
                value={newRoom.capacity}
                onChange={(e) => setNewRoom({ ...newRoom, capacity: e.target.value })}
                className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
            </div>
            <textarea
              placeholder="Description (optional)"
              value={newRoom.description}
              onChange={(e) => setNewRoom({ ...newRoom, description: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              rows="3"
            />
            <button
              type="submit"
              className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700"
            >
              Create Room
            </button>
          </form>
        )}
      </div>

      {/* Rooms List */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b">
          <h3 className="text-lg font-semibold">Existing Rooms</h3>
        </div>
        <div className="divide-y divide-gray-200">
          {rooms.map(room => {
            const location = locations.find(loc => loc.id === room.location_id);
            return (
              <div key={room.id} className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-900">{room.name}</h4>
                    <p className="text-sm text-gray-600 mt-1">
                      Location: {location?.name || 'Unknown'} | Capacity: {room.capacity}
                    </p>
                    {room.description && (
                      <p className="text-sm text-gray-500 mt-2">{room.description}</p>
                    )}
                    {room.features && room.features.length > 0 && (
                      <p className="text-sm text-gray-500 mt-1">
                        Features: {room.features.join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center space-x-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      room.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {room.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <button
                      onClick={() => handleToggleRoom(room.id, room.is_active)}
                      className={`text-sm font-medium ${
                        room.is_active ? 'text-red-600 hover:text-red-800' : 'text-green-600 hover:text-green-800'
                      }`}
                    >
                      {room.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// Admin Notifications Panel Component
const AdminNotificationsPanel = () => {
  const [customNotification, setCustomNotification] = useState({
    recipients: [],
    subject: '',
    body: ''
  });
  const [newRecipient, setNewRecipient] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const addRecipient = () => {
    if (newRecipient && !customNotification.recipients.includes(newRecipient)) {
      setCustomNotification({
        ...customNotification,
        recipients: [...customNotification.recipients, newRecipient]
      });
      setNewRecipient('');
    }
  };

  const removeRecipient = (email) => {
    setCustomNotification({
      ...customNotification,
      recipients: customNotification.recipients.filter(r => r !== email)
    });
  };

  const handleSendNotification = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      await axios.post(`${API}/notifications/send-custom`, customNotification);
      setMessage('Notification sent successfully!');
      setCustomNotification({ recipients: [], subject: '', body: '' });
    } catch (error) {
      setMessage('Failed to send notification');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold mb-4">Send Custom Notification</h3>
      
      {message && (
        <div className={`px-4 py-3 rounded mb-4 ${
          message.includes('successfully') 
            ? 'bg-green-100 border border-green-400 text-green-700'
            : 'bg-red-100 border border-red-400 text-red-700'
        }`}>
          {message}
        </div>
      )}

      <form onSubmit={handleSendNotification} className="space-y-4">
        {/* Recipients */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Recipients</label>
          <div className="flex gap-2 mb-2">
            <input
              type="email"
              placeholder="Enter email address"
              value={newRecipient}
              onChange={(e) => setNewRecipient(e.target.value)}
              className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={addRecipient}
              className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700"
            >
              Add
            </button>
          </div>
          {customNotification.recipients.length > 0 && (
            <div className="space-y-1">
              {customNotification.recipients.map((email, index) => (
                <div key={index} className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded">
                  <span className="text-sm">{email}</span>
                  <button
                    type="button"
                    onClick={() => removeRecipient(email)}
                    className="text-red-600 hover:text-red-800 text-sm"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Subject */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Subject</label>
          <input
            type="text"
            value={customNotification.subject}
            onChange={(e) => setCustomNotification({ ...customNotification, subject: e.target.value })}
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            required
          />
        </div>

        {/* Body */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Message</label>
          <textarea
            value={customNotification.body}
            onChange={(e) => setCustomNotification({ ...customNotification, body: e.target.value })}
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            rows="6"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading || customNotification.recipients.length === 0}
          className="bg-indigo-600 text-white px-6 py-2 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
        >
          {loading ? 'Sending...' : 'Send Notification'}
        </button>
      </form>
    </div>
  );
};

// Audit Logs View Component
const AuditLogsView = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filters, setFilters] = useState({
    action: '',
    user_id: '',
    start_date: '',
    end_date: ''
  });

  useEffect(() => {
    fetchAuditLogs();
  }, [page, filters]);

  const fetchAuditLogs = async () => {
    try {
      const params = { page, limit: 50, ...filters };
      Object.keys(params).forEach(key => {
        if (!params[key]) delete params[key];
      });

      const response = await axios.get(`${API}/audit-logs`, { params });
      setLogs(response.data.logs);
      setTotalPages(response.data.pages);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center">Loading audit logs...</div>;
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Audit Logs</h2>
      
      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Action</label>
            <select
              value={filters.action}
              onChange={(e) => setFilters({ ...filters, action: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="">All Actions</option>
              <option value="user_login">User Login</option>
              <option value="user_logout">User Logout</option>
              <option value="meeting_created">Meeting Created</option>
              <option value="meeting_updated">Meeting Updated</option>
              <option value="meeting_deleted">Meeting Deleted</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
            <input
              type="date"
              value={filters.end_date}
              onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => setFilters({ action: '', user_id: '', start_date: '', end_date: '' })}
              className="w-full bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Timestamp</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Resource</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Details</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {logs.map(log => (
              <tr key={log.id}>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {new Date(log.timestamp).toLocaleString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {log.user_email || 'System'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs">
                    {log.action.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {log.resource_type || '-'}
                </td>
                <td className="px-6 py-4 text-sm text-gray-900">
                  {log.details ? JSON.stringify(log.details) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center mt-6 space-x-2">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="px-4 py-2 text-sm text-gray-700">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

// Helper component for stat cards
const StatCard = ({ title, value, color = "blue", icon }) => (
  <div className={`bg-white p-6 rounded-lg shadow border-l-4 border-${color}-500`}>
    <div className="flex items-center">
      <div className="flex-1">
        <h3 className="text-lg font-semibold text-gray-700">{title}</h3>
        <p className={`text-2xl font-bold text-${color}-600`}>{value || 0}</p>
      </div>
      {icon && <div className="text-3xl text-gray-400">{icon}</div>}
    </div>
  </div>
);

// Main App Component
function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } />
            <Route path="/admin" element={
              <AdminRoute>
                <Dashboard />
              </AdminRoute>
            } />
            <Route path="/" element={<Navigate to="/dashboard" />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}

export default App;