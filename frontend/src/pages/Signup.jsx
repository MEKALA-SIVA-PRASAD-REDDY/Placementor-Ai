import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Mail, Lock, User, AlertCircle, Phone, BookOpen, FileText } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';

const Signup = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'student', // default
    roll_no: '',
    branch: '',
    phone: '',
  });
  
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { signup } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await signup(formData);
      navigate(user.role === 'tpo' ? '/tpo/dashboard' : '/student/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to register. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-base py-12 px-4 sm:px-6 lg:px-8 relative">
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle showLabel />
      </div>
      <div className="max-w-md w-full space-y-8 card animate-scale-in">
        <div>
          <div className="mx-auto w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
            <span className="text-white font-bold text-2xl">P</span>
          </div>
          <h2 className="mt-6 text-center text-3xl font-bold text-ink tracking-tight">
            Create an account
          </h2>
          <p className="mt-2 text-center text-sm text-ink/60">
            Join PlaceMentor to start your career journey
          </p>
        </div>

        {error && (
          <div className="bg-alert-light border border-alert/20 rounded-md p-4 flex items-start gap-3">
            <AlertCircle className="text-alert mt-0.5 flex-shrink-0" size={18} />
            <p className="text-sm text-alert-dark">{error}</p>
          </div>
        )}

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          
          {/* Role Selection */}
          <div className="flex gap-4 mb-6">
            <label className={`flex-1 flex items-center justify-center py-3 border rounded-lg cursor-pointer transition-colors ${formData.role === 'student' ? 'border-primary bg-primary-50 text-primary font-medium' : 'border-border text-ink/70 hover:bg-surface-secondary'}`}>
              <input type="radio" name="role" value="student" className="hidden" checked={formData.role === 'student'} onChange={handleChange} />
              Student
            </label>
            <label className={`flex-1 flex items-center justify-center py-3 border rounded-lg cursor-pointer transition-colors ${formData.role === 'tpo' ? 'border-primary bg-primary-50 text-primary font-medium' : 'border-border text-ink/70 hover:bg-surface-secondary'}`}>
              <input type="radio" name="role" value="tpo" className="hidden" checked={formData.role === 'tpo'} onChange={handleChange} />
              TPO / Admin
            </label>
          </div>

          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="name">Full Name</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="text-ink/40" size={18} />
                </div>
                <input
                  id="name" name="name" type="text" required
                  className="input pl-10" placeholder="John Doe"
                  value={formData.name} onChange={handleChange}
                />
              </div>
            </div>
            
            <div>
              <label className="label" htmlFor="email">Email address</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="text-ink/40" size={18} />
                </div>
                <input
                  id="email" name="email" type="email" required
                  className="input pl-10" placeholder="you@university.edu"
                  value={formData.email} onChange={handleChange}
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="text-ink/40" size={18} />
                </div>
                <input
                  id="password" name="password" type="password" required minLength={6}
                  className="input pl-10" placeholder="••••••••"
                  value={formData.password} onChange={handleChange}
                />
              </div>
            </div>

            {/* Student specific fields */}
            {formData.role === 'student' && (
              <>
                <div className="pt-4 border-t border-border">
                  <h4 className="text-sm font-medium text-ink mb-4">Student Details (Optional)</h4>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label" htmlFor="roll_no">Roll Number</label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <FileText className="text-ink/40" size={18} />
                          </div>
                          <input
                            id="roll_no" name="roll_no" type="text"
                            className="input pl-10" placeholder="CS2021"
                            value={formData.roll_no} onChange={handleChange}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="label" htmlFor="phone">Phone</label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <Phone className="text-ink/40" size={18} />
                          </div>
                          <input
                            id="phone" name="phone" type="tel"
                            className="input pl-10" placeholder="9876543210"
                            value={formData.phone} onChange={handleChange}
                          />
                        </div>
                      </div>
                    </div>
                    
                    <div>
                      <label className="label" htmlFor="branch">Branch / Specialization</label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <BookOpen className="text-ink/40" size={18} />
                        </div>
                        <select 
                          id="branch" name="branch" 
                          className="input pl-10"
                          value={formData.branch} onChange={handleChange}
                        >
                          <option value="">Select branch...</option>
                          <option value="Computer Science">Computer Science</option>
                          <option value="Information Technology">Information Technology</option>
                          <option value="Electronics">Electronics</option>
                          <option value="Mechanical">Mechanical</option>
                          <option value="Civil">Civil</option>
                          <option value="MBA">MBA</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full btn btn-primary py-3 mt-6"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <div className="text-center mt-6">
          <p className="text-sm text-ink/60">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-primary hover:text-primary-dark">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;
