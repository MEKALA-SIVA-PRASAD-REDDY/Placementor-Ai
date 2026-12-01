import { useState, useEffect } from 'react';
import { Bell, User, LogOut, ChevronDown, Menu } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import client from '../api/client';
import { Link, useNavigate } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';

export const TopBar = ({ onMenuClick, isMenuOpen }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Fetch unread notifications count
    const fetchNotifications = async () => {
      try {
        const res = await client.get('/notifications');
        const unread = res.data.filter(n => !n.read).length;
        setUnreadCount(unread);
      } catch (err) {
        console.error("Failed to fetch notifications", err);
      }
    };
    
    if (user) {
      fetchNotifications();
    }
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <button
          type="button"
          className="mobile-menu-button"
          aria-label="Open navigation menu"
          aria-controls="main-navigation"
          aria-expanded={isMenuOpen}
          onClick={onMenuClick}
        >
          <Menu size={22} />
        </button>
        <Link to="/" className="mobile-brand">
          <span className="mobile-brand-mark">P</span>
          <span>PlaceMentor</span>
        </Link>
        {/* Breadcrumbs or Page Title could go here based on route */}
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle />
        <Link to={user?.role === 'tpo' ? '/tpo/dashboard' : '/student/notifications'} className="relative p-2 text-ink/70 hover:bg-surface-secondary rounded-full transition-colors">
          <Bell size={20} />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-alert rounded-full"></span>
          )}
        </Link>

        <div className="relative">
          <button 
            className="flex items-center gap-3 p-1.5 hover:bg-surface-secondary rounded-lg transition-colors"
            onClick={() => setDropdownOpen(!dropdownOpen)}
          >
            <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center text-primary font-medium">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-sm font-medium text-ink leading-tight">{user?.name || 'User'}</p>
              <p className="text-xs text-ink/50 capitalize">{user?.role || 'Guest'}</p>
            </div>
            <ChevronDown size={16} className="text-ink/50" />
          </button>

          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setDropdownOpen(false)}></div>
              <div className="absolute right-0 mt-2 w-48 bg-surface rounded-lg shadow-dropdown border border-border z-50 py-1 animate-scale-in origin-top-right">
                <div className="px-4 py-2 border-b border-border mb-1 md:hidden">
                  <p className="text-sm font-medium text-ink truncate">{user?.name}</p>
                  <p className="text-xs text-ink/50 capitalize">{user?.role}</p>
                </div>
                {user?.role === 'student' && (
                  <Link 
                    to="/student/profile" 
                    className="flex items-center gap-2 px-4 py-2 text-sm text-ink/80 hover:bg-surface-secondary hover:text-ink w-full text-left"
                    onClick={() => setDropdownOpen(false)}
                  >
                    <User size={16} />
                    Profile
                  </Link>
                )}
                <button 
                  onClick={handleLogout}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-alert hover:bg-alert-light w-full text-left"
                >
                  <LogOut size={16} />
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
