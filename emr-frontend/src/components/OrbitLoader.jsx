// src/components/OrbitLoader.jsx
import React from 'react';
import { useTenant } from '../context/TenantContext';

const OrbitLoader = ({ size = 120, label = 'Loading…' }) => {
  const { hospitalLogo, loading } = useTenant(); // ✅ Get 'loading' from context

  // If still fetching hospital data, show the platform logo
  const logoSrc = loading ? '/logo.png' : (hospitalLogo || '/logo.png');

  return (
    <div className="orbit-loader" style={{ width: size, height: size }}>
      <div className="orbit-ring">
        <span className="orbit-dot dot-1" />
        <span className="orbit-dot dot-2" />
        <span className="orbit-dot dot-3" />
      </div>
      <img src={logoSrc} alt="Loading" className="orbit-logo" style={{ objectFit: 'contain' }} />
      {label && <div className="orbit-label">{label}</div>}
    </div>
  );
};

export default OrbitLoader;