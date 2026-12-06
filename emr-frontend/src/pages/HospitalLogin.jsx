// src/pages/HospitalLogin.jsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import api from '../api/client';
import toast from 'react-hot-toast';
import OrbitLoader from '../components/OrbitLoader'; // ✅ Import the loader
import './Login.css';
import { unlockAudio } from '../utils/notificationSound';

const HospitalLogin = () => {
  const { hospitalSlug } = useParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  const { setTenant, hospitalLogo, hospitalName } = useTenant(); // ✅ Use dynamic tenant data

  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingHospital, setLoadingHospital] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // ✅ Fetch hospital by slug on mount
  useEffect(() => {
    const fetchHospital = async () => {
      try {
        const res = await api.get(`/hospitals/slug/${hospitalSlug}`);
        setHospital(res.data);
        
        // ✅ Immediately update the TenantContext so the whole app knows
        if (res.data) {
          setTenant(res.data.id, res.data, res.data.settings);
        }
      } catch (error) {
        console.error('Hospital fetch failed:', error);
        setNotFound(true);
      } finally {
        setLoadingHospital(false);
      }
    };
    if (hospitalSlug) fetchHospital();
  }, [hospitalSlug, setTenant]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    unlockAudio(); 
    setLoading(true);

    try {
      // ✅ Unlock audio on user click
      const { unlockAudio } = await import('../utils/notificationSound');
      unlockAudio();

      const res = await api.post('/auth/login', {
        identifier: identifier.trim(),
        password: password.trim(),
        hospitalSlug: hospitalSlug, // ✅ Send slug so backend resolves correct tenant
      });

      const { token, staff } = res.data;

      if (!token || !staff) {
        toast.error('Login response was missing a token or staff record.');
        return;
      }

      // Save token & user
      login(token, staff);
      
      // Ensure tenant is set (in case fetch failed earlier)
      if (staff.tenantId && !hospital) {
        setTenant(staff.tenantId);
      }

      toast.success(`Welcome, ${staff.firstName}!`);
      navigate('/');

    } catch (error) {
      const status = error.response?.status;
      const data = error.response?.data;

      if (status === 409) {
        toast.error(data?.error || 'Ambiguous login. Please check your hospital link.');
      } else if (status === 401) {
        toast.error('Invalid credentials. Please try again.');
      } else if (status === 403) {
        toast.error(data?.error || 'Hospital is suspended. Contact support.');
      } else {
        toast.error(data?.error || 'Login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // ✅ Show the loader while fetching hospital data
  if (loadingHospital) {
    return (
      <div className="login-screen">
        <OrbitLoader label="Loading hospital..." />
      </div>
    );
  }

  // ✅ Show 404 UI if hospital not found
  if (notFound || !hospital) {
    return (
      <div className="login-screen">
        <div className="login-container" style={{ textAlign: 'center' }}>
          <h2 style={{ color: '#ef4444', marginBottom: '16px' }}>🏥 Hospital Not Found</h2>
          <p style={{ color: '#6b7280', marginBottom: '24px' }}>
            The hospital link <strong>"{hospitalSlug}"</strong> is invalid or the hospital is suspended.
          </p>
          <Link to="/login" className="btn btn-primary" style={{ display: 'inline-block' }}>
            Go to Central Login
          </Link>
        </div>
      </div>
    );
  }

  // ✅ Once loaded, show the branded login form
  return (
    <div className="login-screen">
      <div className="login-container">
        <div className="login-header">
          {/* ✅ Use the hospital's logo, fallback to hospital state, then default */}
          <img 
            src={hospital.logoUrl || hospitalLogo || '/logo.png'} 
            alt={hospital.name || hospitalName || 'Hospital'} 
            onError={(e) => { e.target.src = '/logo.png'; }}
          />
          <h1>{hospital.name || hospitalName || 'Hospital Login'}</h1>
          <p className="subtitle">{hospital.city ? `${hospital.city} Branch` : 'Electronic Medical Records'}</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="identifier">Username or Email</label>
            <input
              id="identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter your username or email"
              required
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="password-wrapper">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading ? 'Authenticating…' : 'Sign In'}
          </button>
        </form>

        <div className="login-footer">
          <p className="login-footer-help">
            Having trouble? Contact your hospital administrator.
          </p>
          <p className="login-footer-platform">
            Platform operator? <Link to="/platform/login">Sign in here</Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default HospitalLogin;