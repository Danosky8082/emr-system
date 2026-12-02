import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import toast from 'react-hot-toast';
import { playNotificationSound, unlockAudio } from '../utils/notificationSound';


const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const prevIdsRef = useRef(new Set());

  const fetchNotifications = async () => {
  try {
    const res = await api.get('/notifications?unreadOnly=true');
    const newNotifications = res.data;

    const newIds = new Set(newNotifications.map(n => n.id));
    const hasNewNotification = newNotifications.some(
      n => !prevIdsRef.current.has(n.id)
    );

    console.log('🔔 POLL RESULT:', {
      total: newNotifications.length,
      prevIdsSize: prevIdsRef.current.size,
      hasNewNotification,
      newIds: [...newIds],
      prevIds: [...prevIdsRef.current],
    });

    if (hasNewNotification && prevIdsRef.current.size > 0) {
      console.log('🔔 CALLING playNotificationSound()');
      playNotificationSound();
    } else {
      console.log('🔕 SKIPPING sound. Reason:',
        !hasNewNotification ? 'no new notification' : 'first fetch (prevIds empty)');
    }

    prevIdsRef.current = newIds;
    setNotifications(newNotifications);
  } catch (error) {
    console.error('Failed to load notifications', error);
  }
};

  // Poll every 30 seconds for new alerts
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
  // Unlock on first click/keypress anywhere
  const unlock = () => unlockAudio();
  document.addEventListener('click', unlock, { once: true });
  document.addEventListener('keydown', unlock, { once: true });
  return () => {
    document.removeEventListener('click', unlock);
    document.removeEventListener('keydown', unlock);
  };
}, []);

  const handleRead = async (id, link) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.filter(n => n.id !== id));
      prevIdsRef.current.delete(id);
      if (link) navigate(link);
      setIsOpen(false);
    } catch (error) {
      toast.error('Failed to mark as read');
    }
  };

  const unreadCount = notifications.length;

  return (
    <div className="notification-wrapper" ref={dropdownRef} style={{ position: 'relative' }}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{ background: 'none', border: 'none', color: 'white', fontSize: '20px', cursor: 'pointer', position: 'relative' }}
        aria-label="Notifications"
      >
        🔔
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute', top: '-5px', right: '-5px',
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
            {notifications.length === 0 ? (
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
                    {n.title}
                  </div>
                  <div style={{ fontSize: '13px', color: '#4b5563', lineHeight: '1.4' }}>
                    {n.message}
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