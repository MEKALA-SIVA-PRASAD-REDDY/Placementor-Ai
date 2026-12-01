import { Link } from 'react-router-dom';
import { ArrowRight, Target, Video, MessageSquare, BarChart } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';

const Landing = () => {
  return (
    <div className="min-h-screen bg-base overflow-x-hidden">
      {/* Navbar */}
      <nav className="fixed top-0 w-full bg-surface/80 backdrop-blur-md border-b border-border z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-xl">P</span>
            </div>
            <span className="font-bold text-xl tracking-tight text-ink">PlaceMentor AI</span>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <ThemeToggle showLabel />
            <Link to="/login" className="text-sm font-medium text-ink hover:text-primary transition-colors">
              Sign In
            </Link>
            <Link to="/signup" className="btn btn-primary btn-sm hidden sm:flex">
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary-dark text-sm font-medium mb-8 animate-fade-in">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
          </span>
          AI-Powered Campus Placement Management
        </div>
        
        <h1 className="text-5xl md:text-7xl font-black text-ink tracking-tight mb-6 animate-scale-in">
          Crack Your Dream <br className="hidden md:block" />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
            Placement Drive
          </span>
        </h1>
        
        <p className="text-lg md:text-xl text-ink/60 max-w-2xl mx-auto mb-10 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          An all-in-one platform for TPOs to manage recruitment, and for students to practice with AI interviewers, get ATS resume scores, and participate in GD simulators.
        </p>
        
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <Link to="/signup" className="btn btn-primary py-4 px-8 text-lg w-full sm:w-auto">
            Start Practicing Free <ArrowRight className="ml-2" size={20} />
          </Link>
          <Link to="/login" className="btn bg-surface-secondary text-ink hover:bg-border py-4 px-8 text-lg w-full sm:w-auto">
            TPO Login
          </Link>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-ink mb-4">Master Every Round with AI</h2>
            <p className="text-ink/60 max-w-2xl mx-auto">Our local, open-source NLP pipelines evaluate your performance exactly like real recruiters.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="card hover:-translate-y-2 transition-transform duration-300 border-primary/20 bg-gradient-to-br from-primary-50 to-transparent">
              <div className="w-12 h-12 rounded-xl bg-primary/20 text-primary flex items-center justify-center mb-6">
                <Target size={24} />
              </div>
              <h3 className="text-xl font-bold text-ink mb-3">ATS Resume Scoring</h3>
              <p className="text-ink/60 leading-relaxed">
                Upload your resume to get an instant ATS compatibility score against any job description using transformer-based semantic matching.
              </p>
            </div>

            <div className="card hover:-translate-y-2 transition-transform duration-300 border-secondary/20 bg-gradient-to-br from-secondary-50 to-transparent">
              <div className="w-12 h-12 rounded-xl bg-secondary/20 text-secondary flex items-center justify-center mb-6">
                <Video size={24} />
              </div>
              <h3 className="text-xl font-bold text-ink mb-3">Voice Mock Interviews</h3>
              <p className="text-ink/60 leading-relaxed">
                Speak directly into your microphone. Our AI evaluates your grammar, relevance, and filler words to generate detailed feedback.
              </p>
            </div>

            <div className="card hover:-translate-y-2 transition-transform duration-300 border-alert/20 bg-gradient-to-br from-alert-light to-transparent">
              <div className="w-12 h-12 rounded-xl bg-alert/20 text-alert flex items-center justify-center mb-6">
                <MessageSquare size={24} />
              </div>
              <h3 className="text-xl font-bold text-ink mb-3">Group Discussion Simulator</h3>
              <p className="text-ink/60 leading-relaxed">
                Engage in a live chat room with AI participants. Defend your points, counter arguments, and get scored on logic and relevance.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* For TPOs Section */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="card bg-[#14181F] dark:bg-surface border border-border/40 text-white overflow-hidden relative !p-0">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary rounded-full filter blur-[100px] opacity-20 translate-x-1/2 -translate-y-1/2"></div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2">
              <div className="p-12 lg:p-20 z-10">
                <h2 className="text-3xl lg:text-4xl font-bold mb-6">Streamline Campus Recruitment</h2>
                <ul className="space-y-6 mb-10">
                  <li className="flex items-start gap-4">
                    <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-1">1</div>
                    <div>
                      <h4 className="font-bold text-lg">Manage Companies & Drives</h4>
                      <p className="text-white/60 text-sm">Post job descriptions, set CGPA cutoffs, and track applications.</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-4">
                    <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-1">2</div>
                    <div>
                      <h4 className="font-bold text-lg">AI Readiness Analytics</h4>
                      <p className="text-white/60 text-sm">See which branches need more practice before companies arrive.</p>
                    </div>
                  </li>
                </ul>
                <Link to="/signup" className="btn bg-white text-[#14181F] hover:bg-slate-100 py-3 px-6 inline-flex">
                  Create TPO Account
                </Link>
              </div>
              <div className="hidden lg:block bg-surface-secondary/10 p-12 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>
                {/* Abstract dashboard graphic */}
                <div className="relative w-full h-full bg-surface rounded-xl shadow-2xl border border-white/10 p-4 transform rotate-1 scale-105 opacity-90">
                  <div className="w-full h-8 bg-surface-secondary rounded flex items-center px-4 mb-4">
                     <div className="flex gap-1.5"><div className="w-3 h-3 rounded-full bg-red-400"></div><div className="w-3 h-3 rounded-full bg-amber-400"></div><div className="w-3 h-3 rounded-full bg-green-400"></div></div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mb-4">
                    <div className="h-20 bg-surface-secondary rounded flex items-center justify-center"><BarChart size={24} className="text-primary/50" /></div>
                    <div className="h-20 bg-surface-secondary rounded"></div>
                    <div className="h-20 bg-surface-secondary rounded"></div>
                  </div>
                  <div className="h-32 bg-surface-secondary rounded"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-surface py-12 text-center">
        <p className="text-ink/50 text-sm">
          Built as a Capstone Project • Powered by React, Node.js & NLP Pipelines
        </p>
      </footer>
    </div>
  );
};

export default Landing;
