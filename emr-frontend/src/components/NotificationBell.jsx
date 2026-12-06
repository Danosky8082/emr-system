import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { playNotificationSound, unlockAudio } from '../utils/notificationSound';

const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const prevIdsRef = useRef(new Set());

  useEffect(() => {
    // ✅ Unlock audio on mount (in case the user didn't click the button)
    unlockAudio();

    const fetchNotifications = async () => {
      try {
        const res = await api.get('/notifications?unreadOnly=true');
        const data = Array.isArray(res.data) ? res.data : [];
        setNotifications(data);

        const newIds = new Set(data.map(n => n.id));
        const hasNew = data.some(n => !prevIdsRef.current.has(n.id));

        if (hasNew && prevIdsRef.current.size > 0) {
          // ✅ Play sound
          playNotificationSound();

          // ✅ Show browser push notification (only if permission granted)
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('🔔 New Alert', {
              body: data[0]?.message || 'You have a new notification',
              icon: '/logo.png',
              tag: 'emr-notification',
            });
          }
        }

        prevIdsRef.current = newIds;
      } catch (err) {
        console.warn('Notification fetch failed:', err.message);
      }
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  // Request browser notification permission on mount (once)
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(perm => {
        console.log('Notification permission:', perm);
      });
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRead = async (id, link) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.filter(n => n.id !== id));
      prevIdsRef.current.delete(id);
      if (link) navigate(link);
      setIsOpen(false);
    } catch (err) {
      console.warn('Failed to mark as read');
    }
  };

  const unreadCount = Array.isArray(notifications) ? notifications.length : 0;

  return (
    <div ref={dropdownRef} style={{ position: 'relative' }}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{ background: 'none', border: 'none', color: 'white', fontSize: '20px', cursor: 'pointer', position: 'relative', display: 'flex', alignItems: 'center' }}
        aria-label="Notifications"
      >
        🔔
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute', top: '-5px', right: '-8px',
            background: '#ef4444', color: 'white', borderRadius: '50%',
            width: '18px', height: '18px', fontSize: '11px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold'
          }}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute', top: '100%', right: 0, width: '350px',
          background: 'white', borderRadius: '12px', boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
          zIndex: 1000, marginTop: '10px', overflow: 'hidden'
        }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ color: '#1a1a2e' }}>Notifications</strong>
            <span style={{ fontSize: '12px', color: '#6b7280' }}>{unreadCount} new</span>
          </div>

          <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
            {unreadCount === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280', fontSize: '14px' }}>
                No new notifications
              </div>
            ) : (
              notifications.map(n => (
                <div
                  key={n.id}
                  onClick={() => handleRead(n.id, n.link)}
                  style={{
                    padding: '12px 16px', borderBottom: '1px solid #f3f4f6', cursor: 'pointer',
                    background: n.priority === 'URGENT' ? '#fef2f2' : 'white',
                    borderLeft: n.priority === 'URGENT' ? '4px solid #ef4444'
                      : n.priority === 'HIGH' ? '4px solid #f59e0b'
                      : '4px solid #3b82f6'
                  }}
                >
                  <div style={{ fontWeight: '600', fontSize: '14px', color: '#1a1a2e', marginBottom: '4px' }}>
                    {n.title || 'Notification'}
                  </div>
                  <div style={{ fontSize: '13px', color: '#4b5563', lineHeight: '1.4' }}>
                    {n.message || ''}
                  </div>
                  <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '6px' }}>
                    {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;