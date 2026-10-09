import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { getNotifications, markAllNotificationsRead } from '../services/api';

const linkCls = ({ isActive }) =>
  `text-sm font-medium transition-colors ${isActive ? 'text-brand-700' : 'text-gray-600 hover:text-brand-700'}`;

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getNotifications().then((res) => {
      if (!cancelled) { setNotifications(res.data.notifications); setUnreadCount(res.data.unreadCount); }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  function handleLogout() {
    logout();
    navigate('/');
    setMenuOpen(false);
  }

  const dashboardPath = user?.role === 'FARMER' ? '/farmer/dashboard' : user?.role === 'BUYER' ? '/buyer/dashboard' : '/admin/dashboard';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-100">
      <div className="container-page flex items-center justify-between h-16">
        <Link to="/" className="flex items-center gap-2 font-extrabold text-xl text-brand-800">
          <svg className="w-7 h-7 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" /><path d="M11 20v-5" /></svg>
          FarmLink
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          <NavLink to="/marketplace" className={linkCls}>Marketplace</NavLink>
          <NavLink to="/requirements" className={linkCls}>Buyer Requirements</NavLink>
          <NavLink to="/market-prices" className={linkCls}>Market Prices</NavLink>
          {user && <NavLink to={dashboardPath} className={linkCls}>Dashboard</NavLink>}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <div className="relative">
                <button onClick={() => setNotifOpen((v) => !v)} className="relative p-2 rounded-full hover:bg-gray-100" aria-label="Notifications">
                  <svg className="w-5 h-5 text-gray-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                  {unreadCount > 0 && <span className="absolute top-0.5 right-0.5 w-2 h-2 bg-red-500 rounded-full" />}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 card p-2 max-h-96 overflow-y-auto">
                    <div className="flex items-center justify-between px-2 py-1">
                      <span className="font-semibold text-sm">Notifications</span>
                      {unreadCount > 0 && (
                        <button className="text-xs text-brand-600 hover:underline" onClick={() => { markAllNotificationsRead(); setUnreadCount(0); setNotifications((n) => n.map((x) => ({ ...x, is_read: 1 }))); }}>
                          Mark all read
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 && <p className="text-sm text-gray-400 px-2 py-4 text-center">No notifications yet.</p>}
                    {notifications.map((n) => (
                      <div key={n.id} className={`px-2 py-2 rounded-lg text-sm ${!n.is_read ? 'bg-brand-50' : ''}`}>
                        <p className="font-medium text-gray-900">{n.title}</p>
                        {n.body && <p className="text-gray-500 text-xs mt-0.5">{n.body}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="relative" ref={menuRef}>
                <button onClick={() => setMenuOpen((v) => !v)} className="flex items-center gap-2 rounded-full pl-1 pr-3 py-1 hover:bg-gray-100">
                  <span className="w-8 h-8 rounded-full bg-brand-600 text-white flex items-center justify-center text-sm font-semibold">
                    {(user.profile?.full_name || user.email)[0].toUpperCase()}
                  </span>
                  <span className="text-sm font-medium text-gray-700 max-w-[120px] truncate">{user.profile?.full_name || user.email}</span>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-48 card p-1.5">
                    <Link to={dashboardPath} onClick={() => setMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm hover:bg-gray-50">Dashboard</Link>
                    <Link to={`/${user.role.toLowerCase()}/profile`} onClick={() => setMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm hover:bg-gray-50">My Profile</Link>
                    <button onClick={handleLogout} className="w-full text-left px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50">Log out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost btn-sm">Log in</Link>
              <Link to="/register" className="btn-primary btn-sm">Get Started</Link>
            </>
          )}
        </div>

        <button className="md:hidden p-2" onClick={() => setMobileOpen((v) => !v)} aria-label="Menu">
          <svg className="w-6 h-6 text-gray-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-gray-100 bg-white px-4 py-3 flex flex-col gap-3">
          <NavLink to="/marketplace" onClick={() => setMobileOpen(false)} className={linkCls}>Marketplace</NavLink>
          <NavLink to="/requirements" onClick={() => setMobileOpen(false)} className={linkCls}>Buyer Requirements</NavLink>
          <NavLink to="/market-prices" onClick={() => setMobileOpen(false)} className={linkCls}>Market Prices</NavLink>
          {user ? (
            <>
              <NavLink to={dashboardPath} onClick={() => setMobileOpen(false)} className={linkCls}>Dashboard</NavLink>
              <NavLink to={`/${user.role.toLowerCase()}/profile`} onClick={() => setMobileOpen(false)} className={linkCls}>My Profile</NavLink>
              <button onClick={handleLogout} className="text-left text-sm font-medium text-red-600">Log out</button>
            </>
          ) : (
            <div className="flex gap-3 pt-2">
              <Link to="/login" className="btn-secondary btn-sm flex-1" onClick={() => setMobileOpen(false)}>Log in</Link>
              <Link to="/register" className="btn-primary btn-sm flex-1" onClick={() => setMobileOpen(false)}>Get Started</Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
