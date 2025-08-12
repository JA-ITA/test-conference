import React, { useState, useEffect } from "react";
import "./App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Set up axios defaults
axios.defaults.headers.common['Content-Type'] = 'application/json';

// Status and role constants
const UserStatus = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  INACTIVE: "inactive"
};

const UserRole = {
  ADMIN: "admin",
  USER: "user"
};

// Color scheme for different statuses
const StatusColors = {
  confirmed: "#10b981", // green
  cancelled: "#ef4444", // red
  pending: "#f59e0b", // amber
  available: "#06b6d4", // cyan
  unavailable: "#6b7280", // gray
  booked: "#8b5cf6", // purple
};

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
      const response = await axios.post(`${API}/auth/login`, { email, password });
      const { access_token, user: userData } = response.data;
      
      localStorage.setItem('token', access_token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      
      setToken(access_token);
      setUser(userData);
      
      return { success: true, user: userData };
    } catch (error) {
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
      
      return { 
        success: true, 
        message: response.data.message,
        requiresApproval: true
      };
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
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

// Admin Route Component
const AdminRoute = ({ children }) => {
  const { isAdmin, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }
  
  return isAdmin ? children : <Navigate to="/dashboard" />;
};

// Enhanced Login/Register Component
const LoginRegister = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      window.location.href = '/dashboard';
    }
  }, [isAuthenticated]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    if (isLogin) {
      const result = await login(formData.email, formData.password);
      if (!result.success) {
        setError(result.error);
        setLoading(false);
      } else {
        window.location.href = '/dashboard';
      }
    } else {
      // Registration
      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match');
        setLoading(false);
        return;
      }

      const result = await register(formData.email, formData.password, formData.fullName);
      if (result.success) {
        setMessage(result.message);
        setFormData({ email: '', password: '', fullName: '', confirmPassword: '' });
      } else {
        setError(result.error);
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-xl shadow-lg">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-gray-900">
            Conference Room Booking
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            {isLogin ? 'Sign in to your account' : 'Create your account'}
          </p>
        </div>

        <div className="flex bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setIsLogin(true)}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
              isLogin ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => setIsLogin(false)}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
              !isLogin ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}
          {message && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg">
              {message}
            </div>
          )}

          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-gray-700">Full Name</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Enter your full name"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              placeholder="Enter your email"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Password</label>
            <input
              type="password"
              required
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              placeholder="Enter your password"
              minLength={6}
            />
          </div>

          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-gray-700">Confirm Password</label>
              <input
                type="password"
                required
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Confirm your password"
                minLength={6}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            ) : (
              isLogin ? 'Sign In' : 'Create Account'
            )}
          </button>

          {isLogin && (
            <div className="text-center">
              <p className="text-sm text-gray-600">
                Demo: admin@company.com / admin123
              </p>
            </div>
          )}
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
  const [pendingUsers, setPendingUsers] = useState([]);

  useEffect(() => {
    fetchDashboardData();
    if (isAdmin) {
      fetchPendingUsers();
    }
  }, [isAdmin]);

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

  const fetchPendingUsers = async () => {
    try {
      const response = await axios.get(`${API}/users/pending-approval`);
      setPendingUsers(response.data);
    } catch (error) {
      console.error('Error fetching pending users:', error);
    }
  };

  const StatCard = ({ title, value, color = "blue", icon, onClick }) => (
    <div 
      className={`bg-white p-6 rounded-xl shadow-sm border-l-4 border-${color}-500 hover:shadow-md transition-shadow ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-700">{title}</h3>
          <p className={`text-3xl font-bold text-${color}-600 mt-2`}>{value || 0}</p>
        </div>
        {icon && <div className="text-4xl opacity-20">{icon}</div>}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Enhanced Navigation */}
      <nav className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-sm">CR</span>
                </div>
                <h1 className="text-xl font-bold text-gray-900">Conference Room Booking</h1>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              {pendingUsers.length > 0 && isAdmin && (
                <div className="relative">
                  <button
                    onClick={() => setActiveTab('user-approval')}
                    className="bg-orange-100 text-orange-800 px-3 py-1 rounded-full text-xs font-medium hover:bg-orange-200"
                  >
                    {pendingUsers.length} pending approval{pendingUsers.length > 1 ? 's' : ''}
                  </button>
                </div>
              )}
              <span className="text-gray-700">Welcome, {user?.full_name}</span>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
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
                className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Enhanced Tab Navigation */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto">
          <nav className="flex space-x-8">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: '📊' },
              { id: 'calendar', label: 'Calendar', icon: '📅' },
              { id: 'book-meeting', label: 'Book Meeting', icon: '➕' },
              { id: 'my-meetings', label: 'My Meetings', icon: '📋' },
              { id: 'meeting-management', label: 'Meeting Management', icon: '📅' },
              ...(isAdmin ? [
                { id: 'user-approval', label: 'User Approvals', icon: '👥' },
                { id: 'admin', label: 'Admin Panel', icon: '⚙️' },
                { id: 'audit-logs', label: 'Audit Logs', icon: '📜' }
              ] : [])
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center space-x-2 ${
                  activeTab === tab.id
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto py-6 px-4">
        {activeTab === 'dashboard' && (
          <DashboardContent stats={stats} recentMeetings={recentMeetings} setActiveTab={setActiveTab} />
        )}

        {activeTab === 'calendar' && (
          <EnhancedCalendarView />
        )}

        {activeTab === 'book-meeting' && (
          <EnhancedBookMeetingForm 
            locations={locations} 
            rooms={rooms} 
            equipment={equipment}
            onMeetingCreated={fetchDashboardData}
          />
        )}

        {activeTab === 'my-meetings' && (
          <MyMeetingsView onDataUpdated={fetchDashboardData} />
        )}

        {activeTab === 'meeting-management' && (
          <ComprehensiveMeetingManagement />
        )}

        {activeTab === 'profile' && (
          <ProfileSettings />
        )}

        {activeTab === 'user-approval' && isAdmin && (
          <UserApprovalPanel pendingUsers={pendingUsers} onApprovalComplete={fetchPendingUsers} />
        )}

        {activeTab === 'admin' && isAdmin && (
          <EnhancedAdminPanel onDataUpdated={fetchDashboardData} />
        )}

        {activeTab === 'audit-logs' && isAdmin && (
          <AuditLogsView />
        )}
      </div>
    </div>
  );
};

// Enhanced Dashboard Content Component
const DashboardContent = ({ stats, recentMeetings, setActiveTab }) => {
  const { isAdmin } = useAuth();

  const StatCard = ({ title, value, color = "blue", icon, onClick }) => (
    <div 
      className={`bg-white p-6 rounded-xl shadow-sm border-l-4 border-${color}-500 hover:shadow-md transition-shadow ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-700">{title}</h3>
          <p className={`text-3xl font-bold text-${color}-600 mt-2`}>{value || 0}</p>
        </div>
        {icon && <div className="text-4xl opacity-20">{icon}</div>}
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Dashboard</h2>
        <p className="text-gray-600">Overview of your conference room booking system</p>
      </div>
      
      {/* Enhanced Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Total Locations" 
          value={stats.total_locations} 
          color="green" 
          icon="🏢"
          onClick={() => setActiveTab('admin')}
        />
        <StatCard 
          title="Total Rooms" 
          value={stats.total_rooms} 
          color="blue" 
          icon="🏠"
          onClick={() => setActiveTab('admin')}
        />
        <StatCard 
          title="My Meetings" 
          value={stats.total_meetings} 
          color="purple" 
          icon="📅"
          onClick={() => setActiveTab('my-meetings')}
        />
        <StatCard 
          title="Today's Meetings" 
          value={stats.todays_meetings} 
          color="orange" 
          icon="📋"
          onClick={() => setActiveTab('calendar')}
        />
      </div>

      {/* Additional Admin Stats */}
      {isAdmin && stats.total_users && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatCard 
            title="Total Users" 
            value={stats.total_users} 
            color="indigo" 
            icon="👥"
            onClick={() => setActiveTab('admin')}
          />
          <StatCard 
            title="Active Meetings" 
            value={stats.active_meetings} 
            color="red" 
            icon="🔴"
          />
          <StatCard 
            title="Pending Meetings" 
            value={stats.pending_meetings} 
            color="yellow" 
            icon="⏳"
          />
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-white rounded-xl shadow-sm p-6">
        <h3 className="text-xl font-semibold text-gray-900 mb-4">Quick Actions</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => setActiveTab('book-meeting')}
            className="flex items-center space-x-3 p-4 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
          >
            <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
              <span className="text-white text-lg">➕</span>
            </div>
            <div className="text-left">
              <p className="font-medium text-gray-900">Book Meeting</p>
              <p className="text-sm text-gray-600">Schedule a new meeting</p>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('calendar')}
            className="flex items-center space-x-3 p-4 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
          >
            <div className="w-10 h-10 bg-green-600 rounded-lg flex items-center justify-center">
              <span className="text-white text-lg">📅</span>
            </div>
            <div className="text-left">
              <p className="font-medium text-gray-900">View Calendar</p>
              <p className="text-sm text-gray-600">Check room availability</p>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('my-meetings')}
            className="flex items-center space-x-3 p-4 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors"
          >
            <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center">
              <span className="text-white text-lg">📋</span>
            </div>
            <div className="text-left">
              <p className="font-medium text-gray-900">My Meetings</p>
              <p className="text-sm text-gray-600">Manage your bookings</p>
            </div>
          </button>
        </div>
      </div>

      {/* Recent Meetings */}
      <div className="bg-white rounded-xl shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold text-gray-900">Recent Meetings</h3>
            <button
              onClick={() => setActiveTab('my-meetings')}
              className="text-indigo-600 hover:text-indigo-800 text-sm font-medium"
            >
              View All
            </button>
          </div>
        </div>
        <div className="p-6">
          {recentMeetings.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-6xl mb-4">📅</div>
              <p className="text-gray-500 mb-4">No meetings found</p>
              <button
                onClick={() => setActiveTab('book-meeting')}
                className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 font-medium"
              >
                Book Your First Meeting
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {recentMeetings.slice(0, 5).map((meeting) => (
                <div key={meeting.id} className="border-l-4 border-indigo-500 pl-4 py-3 bg-gray-50 rounded-r-lg">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h4 className="font-semibold text-gray-900">{meeting.title}</h4>
                      <p className="text-sm text-gray-600 mt-1">
                        Organized by: {meeting.organizer_name}
                      </p>
                      <div className="flex items-center space-x-4 mt-2 text-sm text-gray-500">
                        <span>📅 {new Date(meeting.start_time).toLocaleDateString()}</span>
                        <span>🕐 {new Date(meeting.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(meeting.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                        <span>📍 {meeting.room_name}</span>
                      </div>
                      {meeting.invitees && meeting.invitees.length > 0 && (
                        <p className="text-sm text-gray-500 mt-1">
                          👥 {meeting.invitees.length} attendees
                        </p>
                      )}
                    </div>
                    <span 
                      className={`px-3 py-1 rounded-full text-xs font-medium`}
                      style={{ 
                        backgroundColor: `${StatusColors[meeting.status]}20`,
                        color: StatusColors[meeting.status]
                      }}
                    >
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

// Enhanced Calendar View Component
const EnhancedCalendarView = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [rooms, setRooms] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('month'); // month, week, day

  useEffect(() => {
    fetchLocationsAndRooms();
  }, []);

  useEffect(() => {
    fetchCalendarData();
  }, [currentDate, selectedRoom, selectedLocation]);

  const fetchLocationsAndRooms = async () => {
    try {
      const [locationsRes, roomsRes] = await Promise.all([
        axios.get(`${API}/locations`),
        axios.get(`${API}/rooms`)
      ]);
      setLocations(locationsRes.data);
      setRooms(roomsRes.data);
    } catch (error) {
      console.error('Error fetching locations and rooms:', error);
    }
  };

  const fetchCalendarData = async () => {
    setLoading(true);
    try {
      // Use the enhanced calendar API that shows all meetings
      const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
      
      const params = {
        start_date: startOfMonth.toISOString(),
        end_date: endOfMonth.toISOString(),
        room_id: selectedRoom || undefined,
        location_id: selectedLocation || undefined,
        include_cancelled: true // Show cancelled meetings too
      };

      const response = await axios.get(
        `${API}/meetings/calendar/all`,
        { params }
      );
      setCalendarEvents(response.data.events);
    } catch (error) {
      console.error('Error fetching calendar data:', error);
      // Fallback to old API if new one fails
      try {
        const params = {
          room_id: selectedRoom || undefined,
          location_id: selectedLocation || undefined
        };
        const response = await axios.get(
          `${API}/calendar/monthly/${currentDate.getFullYear()}/${currentDate.getMonth() + 1}`,
          { params }
        );
        setCalendarEvents(response.data.events);
      } catch (fallbackError) {
        console.error('Fallback calendar API also failed:', fallbackError);
      }
    } finally {
      setLoading(false);
    }
  };

  const getDaysInMonth = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    
    // Add empty cells for days before the month starts
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    
    // Add days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(day);
    }
    
    return days;
  };

  const getEventsForDay = (day) => {
    if (!day) return [];
    
    const dayDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
    return calendarEvents.filter(event => {
      const eventDate = new Date(event.start_time);
      return eventDate.toDateString() === dayDate.toDateString();
    });
  };

  const navigateMonth = (direction) => {
    setCurrentDate(prev => {
      const newDate = new Date(prev);
      newDate.setMonth(prev.getMonth() + direction);
      return newDate;
    });
  };

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold text-gray-900">Calendar</h2>
        <div className="flex items-center space-x-4">
          <select
            value={selectedLocation}
            onChange={(e) => {
              setSelectedLocation(e.target.value);
              setSelectedRoom(''); // Reset room selection
            }}
            className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Locations</option>
            {locations.map(location => (
              <option key={location.id} value={location.id}>{location.name}</option>
            ))}
          </select>
          
          <select
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Rooms</option>
            {rooms
              .filter(room => !selectedLocation || room.location_id === selectedLocation)
              .map(room => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
          </select>
        </div>
      </div>

      {/* Calendar Header */}
      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigateMonth(-1)}
              className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50"
            >
              ←
            </button>
            <h3 className="text-2xl font-bold text-gray-900">
              {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
            </h3>
            <button
              onClick={() => navigateMonth(1)}
              className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50"
            >
              →
            </button>
          </div>
          
          <button
            onClick={() => setCurrentDate(new Date())}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium"
          >
            Today
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1">
          {/* Day headers */}
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
            <div key={day} className="p-3 text-center font-medium text-gray-500 bg-gray-50 rounded-t-lg">
              {day}
            </div>
          ))}
          
          {/* Calendar days */}
          {getDaysInMonth().map((day, index) => {
            const dayEvents = getEventsForDay(day);
            const isToday = day && 
              new Date().toDateString() === 
              new Date(currentDate.getFullYear(), currentDate.getMonth(), day).toDateString();
            
            return (
              <div 
                key={index} 
                className={`min-h-[120px] p-2 border border-gray-200 ${
                  day ? 'bg-white hover:bg-gray-50' : 'bg-gray-100'
                } ${isToday ? 'ring-2 ring-indigo-500' : ''}`}
              >
                {day && (
                  <>
                    <div className={`text-sm font-medium mb-2 ${
                      isToday ? 'text-indigo-600' : 'text-gray-900'
                    }`}>
                      {day}
                    </div>
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map(event => (
                        <div
                          key={event.id}
                          className="text-xs p-1 rounded truncate"
                          style={{ 
                            backgroundColor: `${StatusColors[event.status]}20`,
                            color: StatusColors[event.status],
                            borderLeft: `3px solid ${StatusColors[event.status]}`
                          }}
                          title={`${event.title} - ${event.room_name}`}
                        >
                          {event.title}
                        </div>
                      ))}
                      {dayEvents.length > 3 && (
                        <div className="text-xs text-gray-500 font-medium">
                          +{dayEvents.length - 3} more
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-6 flex items-center justify-center space-x-6">
          <div className="flex items-center space-x-2">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: StatusColors.confirmed }}></div>
            <span className="text-sm text-gray-600">Confirmed</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: StatusColors.pending }}></div>
            <span className="text-sm text-gray-600">Pending</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: StatusColors.cancelled }}></div>
            <span className="text-sm text-gray-600">Cancelled</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// Enhanced Book Meeting Form Component
const EnhancedBookMeetingForm = ({ locations, rooms, equipment, onMeetingCreated }) => {
  const { isAdmin } = useAuth();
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
    equipment_requests: [],
    custom_field_values: {}
  });
  const [newInvitee, setNewInvitee] = useState({ email: '', name: '' });
  const [availableRooms, setAvailableRooms] = useState([]);
  const [availableEquipment, setAvailableEquipment] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [roomAvailability, setRoomAvailability] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [customFields, setCustomFields] = useState([]);
  const [availableTimeSlots, setAvailableTimeSlots] = useState([]);

  useEffect(() => {
    // Load custom fields when component mounts
    fetchCustomFields();
  }, []);

  const fetchCustomFields = async () => {
    try {
      const response = await axios.get(`${API}/custom-fields`);
      setCustomFields(response.data);
    } catch (error) {
      console.error('Error fetching custom fields:', error);
    }
  };

  useEffect(() => {
    // Filter rooms and equipment by location
    if (formData.location_id) {
      const filteredRooms = rooms.filter(room => 
        room.location_id === formData.location_id && room.is_active
      );
      const filteredEquipment = equipment.filter(eq => 
        eq.location_id === formData.location_id
      );
      setAvailableRooms(filteredRooms);
      setAvailableEquipment(filteredEquipment);
      // Reset room selection if current room is not in new location
      if (formData.room_id && !filteredRooms.find(room => room.id === formData.room_id)) {
        setFormData(prev => ({ ...prev, room_id: '' }));
      }
    } else {
      setAvailableRooms([]);
      setAvailableEquipment([]);
      setFormData(prev => ({ ...prev, room_id: '' }));
    }
  }, [formData.location_id, rooms, equipment]);

  useEffect(() => {
    if (formData.room_id && formData.start_time && formData.end_time) {
      checkDetailedAvailability();
    }
  }, [formData.room_id, formData.start_time, formData.end_time]);

  const checkDetailedAvailability = async () => {
    if (!formData.room_id || !formData.start_time || !formData.end_time) return;
    
    try {
      const startDate = new Date(formData.start_time);
      const endDate = new Date(formData.end_time);
      const durationHours = Math.ceil((endDate - startDate) / (1000 * 60 * 60));
      
      const response = await axios.get(`${API}/rooms/${formData.room_id}/availability-detailed`, {
        params: {
          date: startDate.toISOString().split('T')[0],
          duration_hours: durationHours
        }
      });
      
      setRoomAvailability(response.data);
      setAlternatives(response.data.alternative_times || []);
    } catch (error) {
      console.error('Error checking availability:', error);
    }
  };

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
      setAlternatives([]);
      onMeetingCreated();
    } catch (error) {
      setError(error.response?.data?.detail || 'Failed to create meeting');
    } finally {
      setLoading(false);
    }
  };

  const selectAlternative = (alternative) => {
    setFormData({
      ...formData,
      room_id: alternative.room_id,
      start_time: alternative.start_time.slice(0, 16), // Format for datetime-local
      end_time: alternative.end_time.slice(0, 16)
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Book a Meeting</h2>
        <p className="text-gray-600">Schedule your conference room and resources</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-6">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Basic Meeting Information */}
          <div>
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Meeting Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Meeting Title *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  required
                  placeholder="e.g., Weekly Team Standup"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Location *
                </label>
                <select
                  value={formData.location_id}
                  onChange={(e) => setFormData({ ...formData, location_id: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  required
                >
                  <option value="">Select Location</option>
                  {locations.filter(loc => loc.is_active).map(location => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                rows="3"
                placeholder="Brief description of the meeting purpose"
              />
            </div>

            <div className="mt-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Meeting Agenda/Notes
              </label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                rows="4"
                placeholder="Meeting agenda, notes, or special instructions"
              />
            </div>
          </div>

          {/* Room & Time Selection */}
          <div>
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Room & Schedule</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Room *
                </label>
                <select
                  value={formData.room_id}
                  onChange={(e) => setFormData({ ...formData, room_id: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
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
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Start Time *
                </label>
                <input
                  type="datetime-local"
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  End Time *
                </label>
                <input
                  type="datetime-local"
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  required
                />
              </div>
            </div>

            {/* Room Availability Status */}
            {roomAvailability && (
              <div className="mt-6">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    <div 
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: StatusColors.available }}
                    ></div>
                    <span className="text-sm text-gray-600">Available</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div 
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: StatusColors.booked }}
                    ></div>
                    <span className="text-sm text-gray-600">Booked</span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-8 gap-1">
                  {roomAvailability.slots?.map((slot, index) => (
                    <div
                      key={index}
                      className="p-2 text-xs text-center rounded"
                      style={{ 
                        backgroundColor: slot.is_available ? `${StatusColors.available}20` : `${StatusColors.booked}20`,
                        color: slot.is_available ? StatusColors.available : StatusColors.booked
                      }}
                      title={slot.is_available ? 
                        `${new Date(slot.start_time).getHours()}:00 - Available` : 
                        `${new Date(slot.start_time).getHours()}:00 - ${slot.meeting_title}`
                      }
                    >
                      {new Date(slot.start_time).getHours()}:00
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Alternative Times */}
            {alternatives.length > 0 && (
              <div className="mt-6">
                <h4 className="text-lg font-medium text-gray-900 mb-3">Alternative Available Times</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {alternatives.slice(0, 6).map((alt, index) => (
                    <div
                      key={index}
                      className="p-4 border border-gray-200 rounded-lg hover:border-indigo-500 cursor-pointer transition-colors"
                      onClick={() => selectAlternative(alt)}
                    >
                      <div className="font-medium text-gray-900">{alt.room_name}</div>
                      <div className="text-sm text-gray-600">{alt.location_name}</div>
                      <div className="text-sm text-indigo-600 mt-1">
                        {new Date(alt.start_time).toLocaleDateString()} {new Date(alt.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(alt.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Continue with rest of form... */}
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => {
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
                setAlternatives([]);
              }}
              className="px-6 py-3 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
            >
              Clear Form
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="flex items-center space-x-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  <span>Creating...</span>
                </div>
              ) : (
                'Book Meeting'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// User Approval Panel Component
const UserApprovalPanel = ({ pendingUsers, onApprovalComplete }) => {
  const [loading, setLoading] = useState(false);

  const handleApproval = async (userId, status, reason = '') => {
    setLoading(true);
    try {
      await axios.post(`${API}/auth/approve-user`, {
        user_id: userId,
        status: status,
        reason: reason || undefined
      });
      onApprovalComplete();
    } catch (error) {
      alert('Failed to process approval');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">User Approvals</h2>
        <p className="text-gray-600">Review and approve pending user registrations</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm">
        {pendingUsers.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-6xl mb-4">✅</div>
            <p className="text-gray-500">No pending approvals</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {pendingUsers.map(user => (
              <div key={user.id} className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900">{user.full_name}</h3>
                    <p className="text-gray-600">{user.email}</p>
                    <p className="text-sm text-gray-500 mt-1">
                      Registered: {new Date(user.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={() => handleApproval(user.id, UserStatus.REJECTED)}
                      disabled={loading}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handleApproval(user.id, UserStatus.APPROVED)}
                      disabled={loading}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// My Meetings Component (simplified for space)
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
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">My Meetings</h2>
        <p className="text-gray-600">Manage your scheduled meetings</p>
      </div>
      <div className="bg-white rounded-xl shadow-sm">
        {meetings.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-6xl mb-4">📅</div>
            <p className="text-gray-500 mb-4">No meetings scheduled</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {meetings.map(meeting => (
              <div key={meeting.id} className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900">{meeting.title}</h3>
                    <p className="text-gray-600">{meeting.description}</p>
                    <div className="mt-2 space-y-1 text-sm text-gray-500">
                      <p>📅 {new Date(meeting.start_time).toLocaleDateString()}</p>
                      <p>🕐 {new Date(meeting.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(meeting.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                      {meeting.room_name && <p>📍 {meeting.room_name}</p>}
                    </div>
                  </div>
                  <span 
                    className="px-3 py-1 rounded-full text-xs font-medium"
                    style={{ 
                      backgroundColor: `${StatusColors[meeting.status]}20`,
                      color: StatusColors[meeting.status]
                    }}
                  >
                    {meeting.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Comprehensive Meeting Management Component
const ComprehensiveMeetingManagement = () => {
  const { user, isAdmin } = useAuth();
  const [meetings, setMeetings] = useState([]);
  const [filteredMeetings, setFilteredMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    status: '',
    dateRange: '',
    search: ''
  });
  const [selectedMeeting, setSelectedMeeting] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [locations, setLocations] = useState([]);
  const [rooms, setRooms] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [meetings, filters]);

  const fetchData = async () => {
    try {
      const [meetingsRes, locationsRes, roomsRes] = await Promise.all([
        axios.get(`${API}/meetings/user/${user.id}`),
        axios.get(`${API}/locations`),
        axios.get(`${API}/rooms`)
      ]);
      setMeetings(meetingsRes.data);
      setLocations(locationsRes.data);
      setRooms(roomsRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...meetings];

    if (filters.status) {
      filtered = filtered.filter(meeting => meeting.status === filters.status);
    }

    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      filtered = filtered.filter(meeting =>
        meeting.title.toLowerCase().includes(searchLower) ||
        meeting.description?.toLowerCase().includes(searchLower) ||
        meeting.organizer_name.toLowerCase().includes(searchLower)
      );
    }

    if (filters.dateRange) {
      const today = new Date();
      filtered = filtered.filter(meeting => {
        const meetingDate = new Date(meeting.start_time);
        switch (filters.dateRange) {
          case 'today':
            return meetingDate.toDateString() === today.toDateString();
          case 'this_week':
            const weekStart = new Date(today.setDate(today.getDate() - today.getDay()));
            const weekEnd = new Date(today.setDate(today.getDate() - today.getDay() + 6));
            return meetingDate >= weekStart && meetingDate <= weekEnd;
          case 'this_month':
            return meetingDate.getMonth() === today.getMonth() && meetingDate.getFullYear() === today.getFullYear();
          case 'upcoming':
            return meetingDate > new Date();
          case 'past':
            return meetingDate < new Date();
          default:
            return true;
        }
      });
    }

    setFilteredMeetings(filtered);
  };

  const handleStatusChange = async (meetingId, newStatus, reason = '') => {
    try {
      await axios.patch(`${API}/meetings/${meetingId}/status?status=${newStatus}`, 
        reason ? { reason } : {}
      );
      fetchData();
    } catch (error) {
      alert('Failed to update meeting status: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handleEditMeeting = async (meetingData) => {
    try {
      await axios.put(`${API}/meetings/${selectedMeeting.id}`, meetingData);
      setShowEditModal(false);
      setSelectedMeeting(null);
      fetchData();
    } catch (error) {
      alert('Failed to update meeting: ' + (error.response?.data?.detail || error.message));
    }
  };

  const MeetingCard = ({ meeting }) => {
    const room = rooms.find(r => r.id === meeting.room_id);
    const location = locations.find(l => l.id === room?.location_id);
    const isUpcoming = new Date(meeting.start_time) > new Date();
    const isPast = new Date(meeting.end_time) < new Date();
    const isActive = new Date(meeting.start_time) <= new Date() && new Date(meeting.end_time) >= new Date();

    return (
      <div className={`border rounded-lg p-4 ${
        meeting.status === 'confirmed' ? 'border-green-200 bg-green-50' : 
        meeting.status === 'cancelled' ? 'border-red-200 bg-red-50' : 
        'border-yellow-200 bg-yellow-50'
      }`}>
        <div className="flex justify-between items-start mb-3">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-gray-900">{meeting.title}</h3>
            <p className="text-sm text-gray-600 mt-1">{meeting.description}</p>
          </div>
          <div className="flex items-center space-x-2">
            <span 
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                meeting.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                meeting.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                'bg-yellow-100 text-yellow-800'
              }`}
            >
              {meeting.status}
            </span>
            {isActive && (
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                Active Now
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-600 mb-3">
          <div>
            <p><strong>📅 Date:</strong> {new Date(meeting.start_time).toLocaleDateString()}</p>
            <p><strong>🕐 Time:</strong> {new Date(meeting.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(meeting.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
            <p><strong>📍 Location:</strong> {room?.name} ({location?.name})</p>
          </div>
          <div>
            <p><strong>👤 Organizer:</strong> {meeting.organizer_name}</p>
            <p><strong>👥 Attendees:</strong> {meeting.invitees?.length || 0}</p>
            <p><strong>⏱️ Duration:</strong> {Math.round((new Date(meeting.end_time) - new Date(meeting.start_time)) / (1000 * 60))} minutes</p>
          </div>
        </div>

        {meeting.notes && (
          <div className="mb-3">
            <p className="text-sm"><strong>📝 Notes:</strong> {meeting.notes}</p>
          </div>
        )}

        {meeting.invitees && meeting.invitees.length > 0 && (
          <div className="mb-3">
            <p className="text-sm font-medium text-gray-700 mb-1">Attendees:</p>
            <div className="flex flex-wrap gap-2">
              {meeting.invitees.map((invitee, index) => (
                <span key={index} className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs">
                  {invitee.name || invitee.email}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t">
          <div className="flex space-x-2 text-xs">
            {meeting.catering_requests?.length > 0 && (
              <span className="bg-orange-100 text-orange-700 px-2 py-1 rounded">🍽️ Catering</span>
            )}
            {meeting.equipment_requests?.length > 0 && (
              <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded">🖥️ Equipment</span>
            )}
          </div>
          
          <div className="flex space-x-2">
            <button
              onClick={() => {
                setSelectedMeeting(meeting);
                setShowEditModal(true);
              }}
              className="text-indigo-600 hover:text-indigo-800 text-sm font-medium"
              disabled={isPast && meeting.status !== 'cancelled'}
            >
              {isPast ? 'View' : 'Edit'}
            </button>
            
            {meeting.status === 'confirmed' && isUpcoming && (
              <button
                onClick={() => {
                  if (window.confirm('Are you sure you want to cancel this meeting?')) {
                    const reason = prompt('Please provide a reason for cancellation (optional):');
                    handleStatusChange(meeting.id, 'cancelled', reason);
                  }
                }}
                className="text-red-600 hover:text-red-800 text-sm font-medium"
              >
                Cancel
              </button>
            )}
            
            {meeting.status === 'cancelled' && isUpcoming && (
              <button
                onClick={() => handleStatusChange(meeting.id, 'confirmed')}
                className="text-green-600 hover:text-green-800 text-sm font-medium"
              >
                Reactivate
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Meeting Management</h2>
        <p className="text-gray-600">Comprehensive management of all your meeting requests</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Filters & Search</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Search</label>
            <input
              type="text"
              placeholder="Search meetings..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
              <option value="rescheduled">Rescheduled</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
            <select
              value={filters.dateRange}
              onChange={(e) => setFilters({ ...filters, dateRange: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Dates</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
            </select>
          </div>
        </div>
      </div>

      {/* Meeting Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold text-gray-700">Total Meetings</h3>
          <p className="text-3xl font-bold text-blue-600 mt-2">{meetings.length}</p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold text-gray-700">Confirmed</h3>
          <p className="text-3xl font-bold text-green-600 mt-2">
            {meetings.filter(m => m.status === 'confirmed').length}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold text-gray-700">Cancelled</h3>
          <p className="text-3xl font-bold text-red-600 mt-2">
            {meetings.filter(m => m.status === 'cancelled').length}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold text-gray-700">Upcoming</h3>
          <p className="text-3xl font-bold text-purple-600 mt-2">
            {meetings.filter(m => new Date(m.start_time) > new Date()).length}
          </p>
        </div>
      </div>

      {/* Meetings List */}
      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-gray-900">
            Your Meetings ({filteredMeetings.length})
          </h3>
          <div className="text-sm text-gray-500">
            Showing {filteredMeetings.length} of {meetings.length} meetings
          </div>
        </div>

        {filteredMeetings.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-6xl mb-4">📅</div>
            <p className="text-gray-500 mb-4">No meetings found matching your criteria</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredMeetings.map(meeting => (
              <MeetingCard key={meeting.id} meeting={meeting} />
            ))}
          </div>
        )}
      </div>

      {/* Edit Meeting Modal would go here - simplified for now */}
      {showEditModal && selectedMeeting && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Meeting Details</h3>
            <div className="space-y-3 text-sm">
              <p><strong>Title:</strong> {selectedMeeting.title}</p>
              <p><strong>Description:</strong> {selectedMeeting.description}</p>
              <p><strong>Date:</strong> {new Date(selectedMeeting.start_time).toLocaleDateString()}</p>
              <p><strong>Time:</strong> {new Date(selectedMeeting.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(selectedMeeting.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
              <p><strong>Status:</strong> {selectedMeeting.status}</p>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedMeeting(null);
                }}
                className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Enhanced Admin Panel Component
const EnhancedAdminPanel = ({ onDataUpdated }) => {
  const [activeAdminTab, setActiveAdminTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);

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
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center">Loading admin panel...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Admin Panel</h2>
        <p className="text-gray-600">Manage users, locations, and system settings</p>
      </div>
      
      {/* Admin Tab Navigation */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'users', label: 'User Management', icon: '👥' },
            { id: 'locations', label: 'Locations', icon: '🏢' },
            { id: 'rooms', label: 'Rooms', icon: '🏠' },
            { id: 'custom-fields', label: 'Custom Fields', icon: '📝' },
            { id: 'settings', label: 'Settings', icon: '⚙️' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveAdminTab(tab.id)}
              className={`py-3 px-1 border-b-2 font-medium text-sm flex items-center space-x-2 ${
                activeAdminTab === tab.id
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {activeAdminTab === 'users' && (
        <EnhancedUserManagement users={users} onUpdated={fetchAdminData} />
      )}

      {activeAdminTab === 'locations' && (
        <EnhancedLocationManagement locations={locations} onUpdated={fetchAdminData} />
      )}

      {activeAdminTab === 'rooms' && (
        <EnhancedRoomManagement rooms={rooms} locations={locations} onUpdated={fetchAdminData} />
      )}

      {activeAdminTab === 'custom-fields' && (
        <CustomFieldsManagement />
      )}

      {activeAdminTab === 'settings' && (
        <SystemSettings />
      )}
    </div>
  );
};

// Enhanced User Management Component
const EnhancedUserManagement = ({ users, onUpdated }) => {
  const [editingUser, setEditingUser] = useState(null);
  const [showAddUser, setShowAddUser] = useState(false);

  const handleUserEdit = async (userId, updates) => {
    try {
      await axios.put(`${API}/users/${userId}`, updates);
      onUpdated();
      setEditingUser(null);
    } catch (error) {
      alert('Failed to update user');
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm">
      <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
        <h3 className="text-xl font-semibold text-gray-900">User Management</h3>
        <button
          onClick={() => setShowAddUser(true)}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium"
        >
          Add User
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.map(user => (
              <tr key={user.id}>
                <td className="px-6 py-4">
                  <div>
                    <div className="text-sm font-medium text-gray-900">{user.full_name}</div>
                    <div className="text-sm text-gray-500">{user.email}</div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <select
                    value={user.role}
                    onChange={(e) => handleUserEdit(user.id, { role: e.target.value })}
                    className="text-sm border border-gray-300 rounded px-2 py-1"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="px-6 py-4">
                  <select
                    value={user.status}
                    onChange={(e) => handleUserEdit(user.id, { status: e.target.value })}
                    className="text-sm border border-gray-300 rounded px-2 py-1"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending</option>
                    <option value="rejected">Rejected</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </td>
                <td className="px-6 py-4 text-sm font-medium space-x-2">
                  <button
                    onClick={() => setEditingUser(user)}
                    className="text-indigo-600 hover:text-indigo-900"
                  >
                    Edit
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

// Custom Fields Management Component
const CustomFieldsManagement = () => {
  const [customFields, setCustomFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddField, setShowAddField] = useState(false);
  const [editingField, setEditingField] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    field_type: 'text',
    label: '',
    placeholder: '',
    required: false,
    options: []
  });
  const [newOption, setNewOption] = useState('');

  useEffect(() => {
    fetchCustomFields();
  }, []);

  const fetchCustomFields = async () => {
    try {
      const response = await axios.get(`${API}/custom-fields?include_inactive=true`);
      setCustomFields(response.data);
    } catch (error) {
      console.error('Error fetching custom fields:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingField) {
        await axios.put(`${API}/custom-fields/${editingField.id}`, formData);
      } else {
        await axios.post(`${API}/custom-fields`, formData);
      }
      fetchCustomFields();
      resetForm();
    } catch (error) {
      alert('Failed to save custom field: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handleDelete = async (fieldId) => {
    if (window.confirm('Are you sure you want to delete this custom field?')) {
      try {
        await axios.delete(`${API}/custom-fields/${fieldId}`);
        fetchCustomFields();
      } catch (error) {
        alert('Failed to delete custom field: ' + (error.response?.data?.detail || error.message));
      }
    }
  };

  const handleToggleActive = async (fieldId, isActive) => {
    try {
      await axios.put(`${API}/custom-fields/${fieldId}`, { is_active: !isActive });
      fetchCustomFields();
    } catch (error) {
      alert('Failed to update custom field: ' + (error.response?.data?.detail || error.message));
    }
  };

  const startEdit = (field) => {
    setEditingField(field);
    setFormData({
      name: field.name,
      field_type: field.field_type,
      label: field.label,
      placeholder: field.placeholder || '',
      required: field.required,
      options: field.options || []
    });
  };

  const resetForm = () => {
    setFormData({
      name: '',
      field_type: 'text',
      label: '',
      placeholder: '',
      required: false,
      options: []
    });
    setShowAddField(false);
    setEditingField(null);
    setNewOption('');
  };

  const addOption = () => {
    if (newOption && !formData.options.includes(newOption)) {
      setFormData({
        ...formData,
        options: [...formData.options, newOption]
      });
      setNewOption('');
    }
  };

  const removeOption = (option) => {
    setFormData({
      ...formData,
      options: formData.options.filter(o => o !== option)
    });
  };

  if (loading) {
    return <div className="text-center py-8">Loading custom fields...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold text-gray-900">Custom Booking Fields</h3>
          <button
            onClick={() => setShowAddField(true)}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium"
          >
            Add Custom Field
          </button>
        </div>

        {(showAddField || editingField) && (
          <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-6 mb-6">
            <h4 className="font-medium mb-4">
              {editingField ? 'Edit Custom Field' : 'Add New Custom Field'}
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Field Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                  placeholder="e.g., department, special_requirements"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Field Type *</label>
                <select
                  value={formData.field_type}
                  onChange={(e) => setFormData({ ...formData, field_type: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="text">Text</option>
                  <option value="textarea">Text Area</option>
                  <option value="number">Number</option>
                  <option value="select">Select Dropdown</option>
                  <option value="checkbox">Checkbox</option>
                  <option value="date">Date</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Label *</label>
                <input
                  type="text"
                  value={formData.label}
                  onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                  placeholder="e.g., Department, Special Requirements"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Placeholder</label>
                <input
                  type="text"
                  value={formData.placeholder}
                  onChange={(e) => setFormData({ ...formData, placeholder: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Optional placeholder text"
                />
              </div>
            </div>

            <div className="mb-4">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.required}
                  onChange={(e) => setFormData({ ...formData, required: e.target.checked })}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="ml-2 text-sm text-gray-700">Required Field</span>
              </label>
            </div>

            {formData.field_type === 'select' && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Options</label>
                <div className="flex space-x-2 mb-2">
                  <input
                    type="text"
                    placeholder="Add option"
                    value={newOption}
                    onChange={(e) => setNewOption(e.target.value)}
                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addOption}
                    className="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 text-sm"
                  >
                    Add
                  </button>
                </div>
                <div className="space-y-1">
                  {formData.options.map((option, index) => (
                    <div key={index} className="flex items-center justify-between bg-gray-50 px-3 py-1 rounded">
                      <span className="text-sm">{option}</span>
                      <button
                        type="button"
                        onClick={() => removeOption(option)}
                        className="text-red-600 hover:text-red-800 text-sm"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex space-x-3">
              <button
                type="submit"
                className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"
              >
                {editingField ? 'Update' : 'Create'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          {customFields.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-6xl mb-4">📝</div>
              <p className="text-gray-500 mb-4">No custom fields created yet</p>
            </div>
          ) : (
            customFields.map(field => (
              <div
                key={field.id}
                className={`border rounded-lg p-4 ${
                  field.is_active ? 'border-green-200 bg-green-50' : 'border-gray-300 bg-gray-100'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900">{field.label}</h4>
                    <p className="text-sm text-gray-600 mt-1">
                      <strong>Name:</strong> {field.name} | 
                      <strong> Type:</strong> {field.field_type} | 
                      <strong> Required:</strong> {field.required ? 'Yes' : 'No'}
                    </p>
                    {field.placeholder && (
                      <p className="text-sm text-gray-500 mt-1">
                        <strong>Placeholder:</strong> {field.placeholder}
                      </p>
                    )}
                    {field.options && field.options.length > 0 && (
                      <div className="mt-2">
                        <p className="text-sm font-medium text-gray-700">Options:</p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {field.options.map((option, i) => (
                            <span key={i} className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs">
                              {option}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <span 
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        field.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {field.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <button
                      onClick={() => startEdit(field)}
                      className="text-indigo-600 hover:text-indigo-800 text-sm"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleToggleActive(field.id, field.is_active)}
                      className={`text-sm ${
                        field.is_active ? 'text-orange-600 hover:text-orange-800' : 'text-green-600 hover:text-green-800'
                      }`}
                    >
                      {field.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      onClick={() => handleDelete(field.id)}
                      className="text-red-600 hover:text-red-800 text-sm"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// Enhanced Location Management Component
const EnhancedLocationManagement = ({ locations, onUpdated }) => {
  const [editingLocation, setEditingLocation] = useState(null);
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [formData, setFormData] = useState({ name: '', address: '', description: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingLocation) {
        await axios.put(`${API}/locations/${editingLocation.id}`, formData);
      } else {
        await axios.post(`${API}/locations`, formData);
      }
      onUpdated();
      setEditingLocation(null);
      setShowAddLocation(false);
      setFormData({ name: '', address: '', description: '' });
    } catch (error) {
      alert('Failed to save location');
    }
  };

  const startEdit = (location) => {
    setEditingLocation(location);
    setFormData({
      name: location.name,
      address: location.address,
      description: location.description || ''
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold text-gray-900">Location Management</h3>
          <button
            onClick={() => setShowAddLocation(true)}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium"
          >
            Add Location
          </button>
        </div>

        {(showAddLocation || editingLocation) && (
          <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-4 mb-6">
            <h4 className="font-medium mb-4">
              {editingLocation ? 'Edit Location' : 'Add New Location'}
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="Location Name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="border border-gray-300 rounded-lg px-3 py-2"
                required
              />
              <input
                type="text"
                placeholder="Address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="border border-gray-300 rounded-lg px-3 py-2"
                required
              />
            </div>
            <textarea
              placeholder="Description (optional)"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full mt-4 border border-gray-300 rounded-lg px-3 py-2"
              rows="3"
            />
            <div className="flex space-x-3 mt-4">
              <button
                type="submit"
                className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"
              >
                {editingLocation ? 'Update' : 'Create'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingLocation(null);
                  setShowAddLocation(false);
                  setFormData({ name: '', address: '', description: '' });
                }}
                className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {locations.map(location => (
            <div
              key={location.id}
              className={`border rounded-lg p-4 ${location.is_active ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900">{location.name}</h4>
                  <p className="text-sm text-gray-600 mt-1">{location.address}</p>
                  {location.description && (
                    <p className="text-sm text-gray-500 mt-2">{location.description}</p>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  <span 
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      location.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {location.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    onClick={() => startEdit(location)}
                    className="text-indigo-600 hover:text-indigo-800 text-sm"
                  >
                    Edit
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

// Enhanced Room Management Component
const EnhancedRoomManagement = ({ rooms, locations, onUpdated }) => {
  const [editingRoom, setEditingRoom] = useState(null);
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    location_id: '',
    capacity: '',
    description: '',
    equipment: [],
    features: []
  });
  const [loading, setLoading] = useState(false);
  const [newEquipment, setNewEquipment] = useState({ name: '', quantity: 1 });
  const [newFeature, setNewFeature] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const roomData = {
        ...formData,
        capacity: parseInt(formData.capacity)
      };

      if (editingRoom) {
        await axios.put(`${API}/rooms/${editingRoom.id}`, roomData);
      } else {
        await axios.post(`${API}/rooms`, roomData);
      }
      
      onUpdated();
      setEditingRoom(null);
      setShowAddRoom(false);
      setFormData({
        name: '',
        location_id: '',
        capacity: '',
        description: '',
        equipment: [],
        features: []
      });
    } catch (error) {
      alert('Failed to save room: ' + (error.response?.data?.detail || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSoftDelete = async (roomId) => {
    if (window.confirm('Are you sure you want to deactivate this room?')) {
      try {
        await axios.patch(`${API}/rooms/${roomId}/soft-delete`);
        onUpdated();
      } catch (error) {
        alert('Failed to deactivate room: ' + (error.response?.data?.detail || error.message));
      }
    }
  };

  const handleRestore = async (roomId) => {
    try {
      await axios.patch(`${API}/rooms/${roomId}/restore`);
      onUpdated();
    } catch (error) {
      alert('Failed to restore room: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handlePermanentDelete = async (roomId) => {
    if (window.confirm('Are you sure you want to permanently delete this room? This action cannot be undone.')) {
      try {
        await axios.delete(`${API}/rooms/${roomId}`);
        onUpdated();
      } catch (error) {
        alert('Failed to delete room: ' + (error.response?.data?.detail || error.message));
      }
    }
  };

  const startEdit = (room) => {
    setEditingRoom(room);
    setFormData({
      name: room.name,
      location_id: room.location_id,
      capacity: room.capacity.toString(),
      description: room.description || '',
      equipment: room.equipment || [],
      features: room.features || []
    });
  };

  const addEquipment = () => {
    if (newEquipment.name && newEquipment.quantity > 0) {
      setFormData({
        ...formData,
        equipment: [...formData.equipment, { ...newEquipment }]
      });
      setNewEquipment({ name: '', quantity: 1 });
    }
  };

  const removeEquipment = (index) => {
    setFormData({
      ...formData,
      equipment: formData.equipment.filter((_, i) => i !== index)
    });
  };

  const addFeature = () => {
    if (newFeature && !formData.features.includes(newFeature)) {
      setFormData({
        ...formData,
        features: [...formData.features, newFeature]
      });
      setNewFeature('');
    }
  };

  const removeFeature = (feature) => {
    setFormData({
      ...formData,
      features: formData.features.filter(f => f !== feature)
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-semibold text-gray-900">Room Management</h3>
          <button
            onClick={() => setShowAddRoom(true)}
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium"
          >
            Add Room
          </button>
        </div>

        {(showAddRoom || editingRoom) && (
          <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-6 mb-6">
            <h4 className="font-medium mb-4">
              {editingRoom ? 'Edit Room' : 'Add New Room'}
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Room Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Location *</label>
                <select
                  value={formData.location_id}
                  onChange={(e) => setFormData({ ...formData, location_id: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="">Select Location</option>
                  {locations.filter(loc => loc.is_active).map(location => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Capacity *</label>
                <input
                  type="number"
                  value={formData.capacity}
                  onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  min="1"
                  required
                />
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                rows="3"
              />
            </div>

            {/* Equipment Section */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Equipment</label>
              <div className="flex space-x-2 mb-2">
                <input
                  type="text"
                  placeholder="Equipment name"
                  value={newEquipment.name}
                  onChange={(e) => setNewEquipment({ ...newEquipment, name: e.target.value })}
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  placeholder="Qty"
                  value={newEquipment.quantity}
                  onChange={(e) => setNewEquipment({ ...newEquipment, quantity: parseInt(e.target.value) || 1 })}
                  className="w-20 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  min="1"
                />
                <button
                  type="button"
                  onClick={addEquipment}
                  className="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 text-sm"
                >
                  Add
                </button>
              </div>
              <div className="space-y-1">
                {formData.equipment.map((eq, index) => (
                  <div key={index} className="flex items-center justify-between bg-gray-50 px-3 py-1 rounded">
                    <span className="text-sm">{eq.name} (Qty: {eq.quantity})</span>
                    <button
                      type="button"
                      onClick={() => removeEquipment(index)}
                      className="text-red-600 hover:text-red-800 text-sm"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Features Section */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">Features</label>
              <div className="flex space-x-2 mb-2">
                <input
                  type="text"
                  placeholder="Feature name"
                  value={newFeature}
                  onChange={(e) => setNewFeature(e.target.value)}
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={addFeature}
                  className="bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 text-sm"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {formData.features.map((feature, index) => (
                  <span
                    key={index}
                    className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs flex items-center space-x-1"
                  >
                    <span>{feature}</span>
                    <button
                      type="button"
                      onClick={() => removeFeature(feature)}
                      className="text-blue-600 hover:text-blue-800"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                type="submit"
                disabled={loading}
                className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {loading ? 'Saving...' : (editingRoom ? 'Update' : 'Create')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingRoom(null);
                  setShowAddRoom(false);
                  setFormData({
                    name: '',
                    location_id: '',
                    capacity: '',
                    description: '',
                    equipment: [],
                    features: []
                  });
                }}
                className="bg-gray-500 text-white px-4 py-2 rounded-lg hover:bg-gray-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rooms.map(room => {
            const location = locations.find(loc => loc.id === room.location_id);
            return (
              <div
                key={room.id}
                className={`border rounded-lg p-4 ${
                  room.is_active 
                    ? 'border-blue-200 bg-blue-50' 
                    : 'border-gray-300 bg-gray-100'
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900">{room.name}</h4>
                    <p className="text-sm text-gray-600">
                      {location?.name || 'Unknown Location'}
                    </p>
                    <p className="text-sm text-gray-500">
                      Capacity: {room.capacity} people
                    </p>
                  </div>
                  <span 
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      room.is_active 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {room.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                
                {room.description && (
                  <p className="text-sm text-gray-600 mb-2">{room.description}</p>
                )}
                
                {room.equipment && room.equipment.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs font-medium text-gray-700 mb-1">Equipment:</p>
                    <div className="text-xs text-gray-600">
                      {room.equipment.map((eq, i) => (
                        <span key={i} className="mr-2">{eq.name} ({eq.quantity})</span>
                      ))}
                    </div>
                  </div>
                )}
                
                {room.features && room.features.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs font-medium text-gray-700 mb-1">Features:</p>
                    <div className="flex flex-wrap gap-1">
                      {room.features.map((feature, i) => (
                        <span key={i} className="bg-gray-200 text-gray-700 px-2 py-1 rounded text-xs">
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                
                <div className="flex items-center justify-between space-x-2 text-xs">
                  <button
                    onClick={() => startEdit(room)}
                    className="text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    Edit
                  </button>
                  
                  {room.is_active ? (
                    <button
                      onClick={() => handleSoftDelete(room.id)}
                      className="text-orange-600 hover:text-orange-800 font-medium"
                    >
                      Deactivate
                    </button>
                  ) : (
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleRestore(room.id)}
                        className="text-green-600 hover:text-green-800 font-medium"
                      >
                        Restore
                      </button>
                      <button
                        onClick={() => handlePermanentDelete(room.id)}
                        className="text-red-600 hover:text-red-800 font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// Profile Settings Component (simplified)
const ProfileSettings = () => {
  const { user, changePassword } = useAuth();
  const [passwords, setPasswords] = useState({
    current: '',
    new: '',
    confirm: ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (passwords.new !== passwords.confirm) {
      setMessage('New passwords do not match');
      return;
    }

    setLoading(true);
    const result = await changePassword(passwords.current, passwords.new);
    setMessage(result.success ? 'Password changed successfully' : result.error);
    setLoading(false);
    if (result.success) {
      setPasswords({ current: '', new: '', confirm: '' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Profile Settings</h2>
        <p className="text-gray-600">Manage your account settings</p>
      </div>
      
      <div className="bg-white rounded-xl shadow-sm p-6">
        <h3 className="text-xl font-semibold text-gray-900 mb-4">User Information</h3>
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
            <label className="block text-sm font-medium text-gray-700">Status</label>
            <p className="mt-1 text-sm text-gray-900 capitalize">{user?.status}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6">
        <h3 className="text-xl font-semibold text-gray-900 mb-4">Change Password</h3>
        
        {message && (
          <div className={`px-4 py-3 rounded-lg mb-4 ${
            message.includes('successfully') 
              ? 'bg-green-50 border border-green-200 text-green-700'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}>
            {message}
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4">
          <input
            type="password"
            placeholder="Current Password"
            value={passwords.current}
            onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-3"
            required
          />
          <input
            type="password"
            placeholder="New Password"
            value={passwords.new}
            onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-3"
            minLength="6"
            required
          />
          <input
            type="password"
            placeholder="Confirm New Password"
            value={passwords.confirm}
            onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-3"
            minLength="6"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? 'Changing...' : 'Change Password'}
          </button>
        </form>
      </div>
    </div>
  );
};

// System Settings Component (placeholder)
const SystemSettings = () => {
  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <h3 className="text-xl font-semibold text-gray-900 mb-4">System Settings</h3>
      <p className="text-gray-600">Advanced system configuration options coming soon...</p>
    </div>
  );
};

// Audit Logs Component (simplified)
const AuditLogsView = () => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Audit Logs</h2>
        <p className="text-gray-600">System activity and user action logs</p>
      </div>
      <div className="bg-white rounded-xl shadow-sm p-6">
        <p className="text-gray-600">Audit logs functionality available in admin panel...</p>
      </div>
    </div>
  );
};

// Main App Component
function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginRegister />} />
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