import { useState, useEffect } from 'react';
import client from '../../api/client';
import { Bell, CheckCircle2 } from 'lucide-react';

const Notifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const res = await client.get('/notifications');
      setNotifications(res.data);
      
      // Mark all as read
      const unreadIds = res.data.filter(n => !n.read).map(n => n.id);
      if (unreadIds.length > 0) {
        // Send parallel requests to mark as read
        await Promise.all(unreadIds.map(id => client.put(`/notifications/${id}/read`)));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- updates follow the async request.
    fetchNotifications();
  }, []);

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <Bell className="text-primary" /> Notifications
        </h1>
        <p className="text-ink/60">Stay updated with the latest announcements and drive updates.</p>
      </div>

      <div className="space-y-4">
        {notifications.length === 0 ? (
          <div className="card py-12 text-center text-ink/50">
            <Bell size={48} className="mx-auto mb-4 opacity-50 text-ink/30" />
            <h3 className="text-lg font-bold text-ink mb-1">No Notifications</h3>
            <p>You're all caught up!</p>
          </div>
        ) : (
          notifications.map((note) => (
            <div key={note.id} className={`card border-l-4 ${!note.read ? 'border-l-primary bg-primary/5' : 'border-l-transparent'}`}>
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-ink">{note.title}</h3>
                <span className="text-xs text-ink/50 whitespace-nowrap ml-4">
                  {new Date(note.created_at).toLocaleString()}
                </span>
              </div>
              <p className="text-sm text-ink/80 leading-relaxed">{note.message}</p>
              {!note.read && (
                <div className="mt-3 flex items-center gap-1 text-xs font-bold text-primary">
                  <CheckCircle2 size={14} /> New
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Notifications;
