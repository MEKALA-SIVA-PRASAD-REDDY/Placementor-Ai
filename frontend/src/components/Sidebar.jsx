import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Building2, 
  Briefcase, 
  BarChart3, 
  FileText,
  Video,
  MessageSquare,
  BrainCircuit,
  Mail,
  X,
  BookOpen
} from 'lucide-react';

export const Sidebar = ({ role, isOpen, onClose }) => {
  const location = useLocation();
  const currentPath = location.pathname;
  const [showDocs, setShowDocs] = useState(false);

  const tpoLinks = [
    { name: 'Dashboard', path: '/tpo/dashboard', icon: LayoutDashboard },
    { name: 'Companies', path: '/tpo/companies', icon: Building2 },
    { name: 'Drives', path: '/tpo/drives', icon: Briefcase },
    { name: 'Reports', path: '/tpo/reports', icon: BarChart3 },
    { name: 'Email Students', path: '/tpo/mail', icon: Mail },
  ];

  const studentLinks = [
    { name: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
    { name: 'Placement Drives', path: '/student/drives', icon: Briefcase },
    { name: 'My Applications', path: '/student/applications', icon: FileText },
    { name: 'Resume Analyzer', path: '/student/resume', icon: FileText },
    { name: 'Mock Interview', path: '/student/interview', icon: Video },
    { name: 'GD Simulator', path: '/student/gd', icon: MessageSquare },
    { name: 'Aptitude Preparation', path: '/student/aptitude', icon: BrainCircuit },
  ];

  const links = role === 'tpo' ? tpoLinks : studentLinks;

  return (
    <>
      {isOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Close navigation menu"
          onClick={onClose}
        />
      )}
      <aside
        id="main-navigation"
        className={`sidebar${isOpen ? ' sidebar-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="p-6">
          <div className="sidebar-brand-row">
            <Link to="/" className="flex items-center gap-2" onClick={onClose}>
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-xl">P</span>
              </div>
              <span className="font-bold text-xl tracking-tight text-ink">PlaceMentor</span>
            </Link>
            <button
              type="button"
              className="sidebar-close"
              aria-label="Close navigation menu"
              onClick={onClose}
            >
              <X size={22} />
            </button>
          </div>
        </div>

        <nav className="flex-1 px-2 py-4 space-y-1">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = currentPath === link.path || currentPath.startsWith(`${link.path}/`);
            return (
              <Link
                key={link.name}
                to={link.path}
                className={isActive ? 'sidebar-link-active' : 'sidebar-link'}
                aria-current={isActive ? 'page' : undefined}
                onClick={onClose}
              >
                <Icon size={20} className={isActive ? 'text-primary' : 'text-ink/50'} />
                {link.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 mt-auto">
          <div className="bg-primary-50 rounded-lg p-4">
            <p className="text-xs text-primary-dark font-medium mb-2">Need help?</p>
            <p className="text-xs text-ink/70 mb-3">Check out our quick guide for workflows and preparation tools.</p>
            <button type="button" onClick={() => setShowDocs(true)} className="btn btn-primary btn-sm w-full">
              Documentation
            </button>
          </div>
        </div>
      </aside>

      {showDocs && (
        <div className="modal-overlay" onClick={() => setShowDocs(false)}>
          <div className="modal-content p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold text-ink flex items-center gap-2">
                <BookOpen size={18} className="text-primary" /> PlaceMentor Quick Guide
              </h3>
              <button type="button" onClick={() => setShowDocs(false)} className="p-1 text-ink/50 hover:text-ink">
                <X size={18} />
              </button>
            </div>
            {role === 'tpo' ? (
              <ul className="space-y-2.5 text-sm text-ink/80">
                <li><strong>Companies:</strong> Add, edit, or remove recruiting partners with CTC package details.</li>
                <li><strong>Drives:</strong> Create drives, configure CGPA/branch criteria, and review or shortlist applicants.</li>
                <li><strong>Reports:</strong> Track branch placement rates, readiness averages, and package distributions.</li>
                <li><strong>Email Students:</strong> Filter students by branch or CGPA and send custom emails or drive announcements.</li>
              </ul>
            ) : (
              <ul className="space-y-2.5 text-sm text-ink/80">
                <li><strong>Placement Drives &amp; Profile:</strong> Keep your CGPA and branch updated to unlock eligible campus drives.</li>
                <li><strong>Resume Analyzer:</strong> Upload a PDF, DOCX, or TXT resume to get an ATS score and keyword gap feedback.</li>
                <li><strong>Mock Interview &amp; GD Simulator:</strong> Practice role-targeted answers and multi-turn group discussions.</li>
                <li><strong>Aptitude Preparation:</strong> Study topic guides, take timed tests, and bookmark tricky questions.</li>
              </ul>
            )}
            <div className="flex justify-end pt-2">
              <button type="button" onClick={() => setShowDocs(false)} className="btn btn-primary btn-sm">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
