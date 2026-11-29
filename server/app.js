import './env.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';

import { store, seedStore, recalculateReadiness } from './store.js';
import {
  hashPassword,
  verifyPassword,
  createAccessToken,
  sanitizeUser,
  requireAuth,
  requireRole,
} from './auth.js';
import {
  analyzeResumeBuffer,
  analyzeInterviewAnswer,
  getAiGdResponse,
  analyzeGdSession,
} from './ml.js';
import {
  SUBJECTS,
  getCatalog,
  getEnrichedQuestions,
  getLesson,
} from './aptitudeLearning.js';
import { Type } from '@google/genai';
import {
  chatWithOllama,
  getOllamaHost,
  getOllamaModel,
  isOllamaConfigured,
} from './ollama.js';
import {
  generateWithGemini,
  getGeminiModel,
  isGeminiConfigured,
} from './gemini.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = fs.existsSync(path.join(__dirname, '..', 'data'))
  ? path.join(__dirname, '..', 'data')
  : path.join(process.cwd(), 'data');

seedStore();

function readJsonData(filename, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf8'));
  } catch {
    return fallback;
  }
}

function sampleArray(arr, count) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function enrichDrive(drive) {
  const company = store.companies.find((c) => c.id === drive.company_id) || null;
  const registration_count = store.registrations.filter((r) => r.drive_id === drive.id).length;
  return {
    ...drive,
    company,
    registration_count,
  };
}

function getStudentForUser(user) {
  return store.students.find((s) => s.user_id === user.id) || null;
}

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const api = express.Router();

// ============================================================================
// Health
// ============================================================================
api.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ============================================================================
// Auth
// ============================================================================
api.post('/auth/signup', (req, res) => {
  const { name, email, password, role = 'student', roll_no = null, branch = null, cgpa = null, phone = null } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ detail: 'Name, email, and password are required' });
  }
  const existing = store.users.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
  if (existing) {
    return res.status(400).json({ detail: 'Email already registered' });
  }
  if (role !== 'student' && role !== 'tpo') {
    return res.status(400).json({ detail: "Role must be 'student' or 'tpo'" });
  }

  const user = {
    id: store.nextId.user++,
    name: String(name).trim(),
    email: String(email).trim(),
    password_hash: hashPassword(String(password)),
    role,
    created_at: new Date().toISOString(),
  };
  store.users.push(user);

  if (role === 'student') {
    const student = {
      id: store.nextId.student++,
      user_id: user.id,
      roll_no: roll_no || null,
      branch: branch || null,
      cgpa: cgpa !== null && cgpa !== '' ? Number(cgpa) : null,
      phone: phone || null,
      resume_url: null,
    };
    store.students.push(student);
    recalculateReadiness(student.id);
  }

  const access_token = createAccessToken({ sub: String(user.id), role: user.role });
  res.json({ access_token, token_type: 'bearer', user: sanitizeUser(user) });
});

api.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = store.users.find((u) => u.email.toLowerCase() === String(email || '').toLowerCase());
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    return res.status(401).json({ detail: 'Invalid email or password' });
  }
  const access_token = createAccessToken({ sub: String(user.id), role: user.role });
  res.json({ access_token, token_type: 'bearer', user: sanitizeUser(user) });
});

api.get('/auth/me', requireAuth, (req, res) => {
  res.json(sanitizeUser(req.user));
});

// ============================================================================
// Students
// ============================================================================
api.get('/students/me', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  const user = sanitizeUser(req.user);
  if (!student) {
    return res.json({ user, student: null });
  }
  res.json({
    ...student,
    user,
    student,
  });
});

api.put('/students/me', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) {
    return res.status(404).json({ detail: 'Student profile not found' });
  }
  const allowed = ['roll_no', 'branch', 'cgpa', 'phone', 'resume_url'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      student[key] =
        key === 'cgpa' && req.body[key] !== null && req.body[key] !== ''
          ? Number(req.body[key])
          : req.body[key] === ''
          ? null
          : req.body[key];
    }
  }
  res.json({
    ...student,
    user: sanitizeUser(req.user),
    student,
  });
});

api.get('/students/me/applications', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.json([]);
  const apps = store.registrations
    .filter((r) => r.student_id === student.id)
    .sort((a, b) => new Date(b.applied_at) - new Date(a.applied_at))
    .map((reg) => {
      const drive = store.drives.find((d) => d.id === reg.drive_id);
      return {
        ...reg,
        drive: drive ? enrichDrive(drive) : null,
      };
    });
  res.json(apps);
});

api.get('/students/dashboard-stats', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.json({ error: 'No student profile' });

  const myRegs = store.registrations.filter((r) => r.student_id === student.id);
  const total_applications = myRegs.length;
  const shortlisted = myRegs.filter((r) => r.status === 'shortlisted').length;
  const selected = myRegs.filter((r) => r.status === 'selected').length;
  const nowTime = Date.now();
  const upcoming_drives = store.drives.filter(
    (d) => ['upcoming', 'active'].includes(d.status) && (!d.deadline || new Date(d.deadline).getTime() > nowTime)
  ).length;
  const unread_notifications = store.notifications.filter(
    (n) => n.user_id === req.user.id && !n.read
  ).length;
  const readiness = store.readinessScores.find((r) => r.student_id === student.id);
  const fields = [student.roll_no, student.branch, student.cgpa, student.phone, student.resume_url];
  const profile_completeness = (fields.filter(Boolean).length / fields.length) * 100;

  res.json({
    total_applications,
    shortlisted,
    selected,
    upcoming_drives,
    unread_notifications,
    readiness: {
      resume_pct: readiness?.resume_pct || 0,
      interview_pct: readiness?.interview_pct || 0,
      gd_pct: readiness?.gd_pct || 0,
      aptitude_pct: readiness?.aptitude_pct || 0,
      overall: readiness?.overall || 0,
    },
    profile_completeness,
  });
});

api.get('/students', requireRole('tpo'), (req, res) => {
  let list = [...store.students];
  if (req.query.branch) {
    list = list.filter((s) => s.branch === req.query.branch);
  }
  if (req.query.min_cgpa) {
    const min = Number(req.query.min_cgpa);
    list = list.filter((s) => s.cgpa !== null && s.cgpa >= min);
  }
  res.json(list);
});

// ============================================================================
// Companies
// ============================================================================
api.get('/companies', (_req, res) => {
  const sorted = [...store.companies].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(sorted);
});

api.get('/companies/:companyId', (req, res) => {
  const company = store.companies.find((c) => c.id === Number(req.params.companyId));
  if (!company) return res.status(404).json({ detail: 'Company not found' });
  res.json(company);
});

api.post('/companies', requireRole('tpo'), (req, res) => {
  const { name, description = null, package_lpa = null, visit_date = null, website = null } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ detail: 'Company name is required' });
  }
  const company = {
    id: store.nextId.company++,
    name: String(name).trim(),
    description,
    package_lpa: package_lpa !== null && package_lpa !== '' ? Number(package_lpa) : null,
    visit_date: visit_date || null,
    website: website || null,
    created_at: new Date().toISOString(),
  };
  store.companies.push(company);
  res.json(company);
});

api.put('/companies/:companyId', requireRole('tpo'), (req, res) => {
  const company = store.companies.find((c) => c.id === Number(req.params.companyId));
  if (!company) return res.status(404).json({ detail: 'Company not found' });
  for (const key of ['name', 'description', 'package_lpa', 'visit_date', 'website']) {
    if (req.body[key] !== undefined) {
      company[key] =
        key === 'package_lpa' && req.body[key] !== null && req.body[key] !== ''
          ? Number(req.body[key])
          : req.body[key];
    }
  }
  res.json(company);
});

api.delete('/companies/:companyId', requireRole('tpo'), (req, res) => {
  const idx = store.companies.findIndex((c) => c.id === Number(req.params.companyId));
  if (idx === -1) return res.status(404).json({ detail: 'Company not found' });
  store.companies.splice(idx, 1);
  res.json({ message: 'Company deleted successfully' });
});

// ============================================================================
// Drives & Registrations
// ============================================================================
api.get('/drives', (req, res) => {
  let list = [...store.drives];
  if (req.query.status) {
    list = list.filter((d) => d.status === req.query.status);
  }
  list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(list.map(enrichDrive));
});

api.get('/drives/eligible', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(404).json({ detail: 'Student profile not found' });

  const activeDrives = store.drives
    .filter((d) => ['upcoming', 'active'].includes(d.status))
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

  const result = activeDrives.map((drive) => {
    const criteria = drive.eligibility_criteria || {};
    let eligible = true;
    if (student.cgpa && criteria.min_cgpa && student.cgpa < criteria.min_cgpa) eligible = false;
    if (criteria.branches?.length && student.branch && !criteria.branches.includes(student.branch)) {
      eligible = false;
    }
    const existingReg = store.registrations.find(
      (r) => r.student_id === student.id && r.drive_id === drive.id
    );
    return {
      ...enrichDrive(drive),
      eligible,
      already_registered: Boolean(existingReg),
      registration_status: existingReg ? existingReg.status : null,
    };
  });
  res.json(result);
});

function handleRegisterForDrive(req, res, driveId) {
  const student = getStudentForUser(req.user);
  if (!student) {
    return res.status(400).json({ detail: 'Complete your student profile first' });
  }
  const drive = store.drives.find((d) => d.id === Number(driveId));
  if (!drive) return res.status(404).json({ detail: 'Drive not found' });
  if (!['upcoming', 'active'].includes(drive.status)) {
    return res.status(400).json({ detail: 'Drive is not accepting registrations' });
  }
  if (drive.deadline && new Date(drive.deadline).getTime() < Date.now()) {
    return res.status(400).json({ detail: 'Registration deadline has passed' });
  }
  const existing = store.registrations.find(
    (r) => r.student_id === student.id && r.drive_id === drive.id
  );
  if (existing) {
    return res.status(400).json({ detail: 'Already registered for this drive' });
  }
  const criteria = drive.eligibility_criteria || {};
  if (student.cgpa && criteria.min_cgpa && student.cgpa < criteria.min_cgpa) {
    return res.status(400).json({ detail: `Minimum CGPA required: ${criteria.min_cgpa}` });
  }
  if (criteria.branches?.length && student.branch && !criteria.branches.includes(student.branch)) {
    return res.status(400).json({ detail: 'Your branch is not eligible for this drive' });
  }
  const registration = {
    id: store.nextId.registration++,
    student_id: student.id,
    drive_id: drive.id,
    status: 'applied',
    current_round: null,
    applied_at: new Date().toISOString(),
  };
  store.registrations.push(registration);
  res.json({ message: 'Successfully registered', registration_id: registration.id });
}

api.post('/drives/register', requireAuth, (req, res) => {
  handleRegisterForDrive(req, res, req.body?.drive_id);
});

api.post('/drives/:driveId/register', requireAuth, (req, res) => {
  handleRegisterForDrive(req, res, req.params.driveId);
});

api.put('/drives/registrations/bulk-status', requireRole('tpo'), (req, res) => {
  const { registration_ids = [], status, current_round } = req.body || {};
  for (const regId of registration_ids) {
    const reg = store.registrations.find((r) => r.id === Number(regId));
    if (reg) {
      reg.status = status;
      if (current_round) reg.current_round = current_round;
      const student = store.students.find((s) => s.id === reg.student_id);
      const drive = store.drives.find((d) => d.id === reg.drive_id);
      if (student) {
        store.notifications.push({
          id: store.nextId.notification++,
          user_id: student.user_id,
          title: 'Application Status Updated',
          message: `Your application for '${drive?.title || 'Placement Drive'}' has been updated to: ${status}`,
          type: status === 'selected' ? 'success' : 'info',
          link: '/student/applications',
          read: false,
          created_at: new Date().toISOString(),
        });
      }
    }
  }
  res.json({ message: `Updated ${registration_ids.length} registrations` });
});

api.put('/drives/registrations/:registrationId/status', requireRole('tpo'), (req, res) => {
  const reg = store.registrations.find((r) => r.id === Number(req.params.registrationId));
  if (!reg) return res.status(404).json({ detail: 'Registration not found' });
  const { status, current_round } = req.body || {};
  reg.status = status;
  if (current_round !== undefined) reg.current_round = current_round;

  const student = store.students.find((s) => s.id === reg.student_id);
  const drive = store.drives.find((d) => d.id === reg.drive_id);
  if (student) {
    store.notifications.push({
      id: store.nextId.notification++,
      user_id: student.user_id,
      title: 'Application Status Updated',
      message: `Your application for '${drive?.title || 'Placement Drive'}' has been updated to: ${status}`,
      type: status === 'selected' ? 'success' : status === 'shortlisted' ? 'warning' : 'info',
      link: '/student/applications',
      read: false,
      created_at: new Date().toISOString(),
    });
  }
  res.json({ message: 'Status updated successfully' });
});

api.get('/drives/:driveId/registrations', requireRole('tpo'), (req, res) => {
  let regs = store.registrations.filter((r) => r.drive_id === Number(req.params.driveId));
  if (req.query.status) regs = regs.filter((r) => r.status === req.query.status);
  const result = regs.map((reg) => {
    const student = store.students.find((s) => s.id === reg.student_id);
    const user = student ? store.users.find((u) => u.id === student.user_id) : null;
    return {
      ...reg,
      student_name: user?.name || null,
      student_roll_no: student?.roll_no || null,
      student_branch: student?.branch || null,
      student_cgpa: student?.cgpa || null,
    };
  });
  res.json(result);
});

api.get('/drives/:driveId', (req, res) => {
  const drive = store.drives.find((d) => d.id === Number(req.params.driveId));
  if (!drive) return res.status(404).json({ detail: 'Drive not found' });
  res.json(enrichDrive(drive));
});

api.post('/drives', requireRole('tpo'), (req, res) => {
  const {
    company_id,
    title,
    description = null,
    job_description = null,
    rounds = [],
    eligibility_criteria = {},
    deadline = null,
    status = 'upcoming',
  } = req.body || {};
  const company = store.companies.find((c) => c.id === Number(company_id));
  if (!company) return res.status(404).json({ detail: 'Company not found' });
  const drive = {
    id: store.nextId.drive++,
    company_id: company.id,
    title,
    description,
    job_description,
    rounds,
    eligibility_criteria,
    deadline,
    status,
    created_at: new Date().toISOString(),
  };
  store.drives.push(drive);
  if (['upcoming', 'active'].includes(drive.status)) {
    for (const student of store.students) {
      store.notifications.push({
        id: store.nextId.notification++,
        user_id: student.user_id,
        title: `New Placement Drive: ${drive.title}`,
        message: `${company.name} is hiring for ${drive.title}. Check your eligibility and apply now.`,
        type: 'info',
        link: '/student/drives',
        read: false,
        created_at: new Date().toISOString(),
      });
    }
  }
  res.json(enrichDrive(drive));
});

api.put('/drives/:driveId', requireRole('tpo'), (req, res) => {
  const drive = store.drives.find((d) => d.id === Number(req.params.driveId));
  if (!drive) return res.status(404).json({ detail: 'Drive not found' });
  for (const key of ['company_id', 'title', 'description', 'job_description', 'rounds', 'eligibility_criteria', 'deadline', 'status']) {
    if (req.body[key] !== undefined && req.body[key] !== null) {
      drive[key] = key === 'company_id' ? Number(req.body[key]) : req.body[key];
    }
  }
  res.json(enrichDrive(drive));
});

api.delete('/drives/:driveId', requireRole('tpo'), (req, res) => {
  const idx = store.drives.findIndex((d) => d.id === Number(req.params.driveId));
  if (idx === -1) return res.status(404).json({ detail: 'Drive not found' });
  store.drives.splice(idx, 1);
  res.json({ message: 'Drive deleted successfully' });
});

// ============================================================================
// Announcements & Notifications
// ============================================================================
api.post('/announcements', requireRole('tpo'), (req, res) => {
  const { title, message, drive_id = null, target_group = 'all' } = req.body || {};
  const announcement = {
    id: store.nextId.announcement++,
    title,
    message,
    drive_id,
    target_group,
    created_by: req.user.id,
    created_at: new Date().toISOString(),
  };
  store.announcements.push(announcement);

  const targets = target_group && target_group !== 'all'
    ? store.students.filter((s) => s.branch === target_group)
    : store.students;
  for (const student of targets) {
    store.notifications.push({
      id: store.nextId.notification++,
      user_id: student.user_id,
      title,
      message,
      type: 'info',
      link: null,
      read: false,
      created_at: new Date().toISOString(),
    });
  }
  res.json(announcement);
});

api.get('/announcements', (_req, res) => {
  const list = [...store.announcements]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 50);
  res.json(list);
});

api.get('/notifications', requireAuth, (req, res) => {
  const list = store.notifications
    .filter((n) => n.user_id === req.user.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 50);
  res.json(list);
});

api.put('/notifications/read-all', requireAuth, (req, res) => {
  for (const n of store.notifications) {
    if (n.user_id === req.user.id && !n.read) n.read = true;
  }
  res.json({ message: 'All notifications marked as read' });
});

api.put('/notifications/:notificationId/read', requireAuth, (req, res) => {
  const notification = store.notifications.find(
    (n) => n.id === Number(req.params.notificationId) && n.user_id === req.user.id
  );
  if (!notification) return res.status(404).json({ detail: 'Notification not found' });
  notification.read = true;
  res.json({ message: 'Marked as read' });
});

// ============================================================================
// Reports
// ============================================================================
api.get('/reports/dashboard-stats', requireRole('tpo'), (_req, res) => {
  const total_students = store.students.length;
  const total_companies = store.companies.length;
  const total_drives = store.drives.length;
  const active_drives = store.drives.filter((d) => ['upcoming', 'active'].includes(d.status)).length;
  const total_registrations = store.registrations.length;
  const selected_count = store.registrations.filter((r) => r.status === 'selected').length;
  const placement_rate = total_students > 0 ? Number(((selected_count / total_students) * 100).toFixed(1)) : 0;
  const pkgs = store.companies.map((c) => c.package_lpa).filter((p) => p !== null && p !== undefined);
  const avg_package = pkgs.length ? Number((pkgs.reduce((a, b) => a + b, 0) / pkgs.length).toFixed(2)) : 0;

  res.json({
    total_students,
    total_companies,
    total_drives,
    active_drives,
    total_registrations,
    selected_count,
    placement_rate,
    avg_package,
  });
});

api.get('/reports/placement-by-branch', requireRole('tpo'), (_req, res) => {
  const branches = [...new Set(store.students.map((s) => s.branch).filter(Boolean))];
  const result = branches.map((branch) => {
    const branchStudents = store.students.filter((s) => s.branch === branch);
    const branchStudentIds = new Set(branchStudents.map((s) => s.id));
    const placed = store.registrations.filter(
      (r) => branchStudentIds.has(r.student_id) && r.status === 'selected'
    ).length;
    const scores = branchStudents
      .map((s) => store.readinessScores.find((r) => r.student_id === s.id)?.overall)
      .filter((v) => typeof v === 'number');
    const avg_readiness = scores.length
      ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1))
      : 0;
    const total = branchStudents.length;
    return {
      branch,
      total_students: total,
      placed,
      percentage: total > 0 ? Number(((placed / total) * 100).toFixed(1)) : 0,
      avg_readiness,
    };
  });
  res.json(result);
});

api.get('/reports/package-distribution', requireRole('tpo'), (_req, res) => {
  const ranges = { '0-5': 0, '5-10': 0, '10-15': 0, '15-20': 0, '20+': 0 };
  for (const c of store.companies) {
    if (c.package_lpa === null || c.package_lpa === undefined) continue;
    const pkg = c.package_lpa;
    if (pkg <= 5) ranges['0-5']++;
    else if (pkg <= 10) ranges['5-10']++;
    else if (pkg <= 15) ranges['10-15']++;
    else if (pkg <= 20) ranges['15-20']++;
    else ranges['20+']++;
  }
  res.json(Object.entries(ranges).map(([range, count]) => ({ range, count })));
});

api.get('/reports/drive-funnel/:driveId', requireRole('tpo'), (req, res) => {
  const driveId = Number(req.params.driveId);
  const statuses = ['applied', 'shortlisted', 'selected', 'rejected'];
  res.json(
    statuses.map((status) => ({
      status,
      count: store.registrations.filter((r) => r.drive_id === driveId && r.status === status).length,
    }))
  );
});

// ============================================================================
// Resume Analyzer
// ============================================================================
api.post('/resume/analyze', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'Resume file is required' });
  }
  const allowedExts = ['.pdf', '.docx', '.doc', '.txt'];
  const ext = path.extname(req.file.originalname || '').toLowerCase();
  if (!allowedExts.includes(ext)) {
    return res.status(400).json({ detail: `File type not supported. Allowed: ${allowedExts.join(', ')}` });
  }

  const student = getStudentForUser(req.user);
  if (!student) {
    return res.status(400).json({ detail: 'Complete your student profile first' });
  }

  const jobDescription = req.body?.job_description || '';
  const analysis = analyzeResumeBuffer(req.file.buffer, req.file.originalname, jobDescription);

  const scoreRecord = {
    id: store.nextId.resumeScore++,
    student_id: student.id,
    ats_score: analysis.ats_score,
    breakdown: analysis.breakdown,
    suggestions: analysis.suggestions,
    skills: analysis.skills,
    missing_keywords: analysis.missing_keywords,
    verdict: analysis.verdict,
    word_count: analysis.word_count,
    contact_info: analysis.contact_info,
    resume_text: analysis.resume_text,
    job_description: jobDescription || null,
    scored_at: new Date().toISOString(),
  };
  store.resumeScores.push(scoreRecord);
  student.resume_url = req.file.originalname;
  recalculateReadiness(student.id, { resume_pct: analysis.ats_score });

  res.json(scoreRecord);
});

api.get('/resume/scores/:studentId', requireAuth, (req, res) => {
  const studentId = Number(req.params.studentId);
  const list = store.resumeScores
    .filter((s) => s.student_id === studentId)
    .sort((a, b) => new Date(b.scored_at) - new Date(a.scored_at))
    .slice(0, 10);
  res.json(list);
});

api.get('/resume/my-scores', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.json([]);
  const list = store.resumeScores
    .filter((s) => s.student_id === student.id)
    .sort((a, b) => new Date(b.scored_at) - new Date(a.scored_at))
    .slice(0, 10);
  res.json(list);
});

api.post('/resume/audit-question', requireAuth, async (req, res) => {
  const { resume_text = '', conversation = [] } = req.body || {};
  if (!String(resume_text).trim()) {
    return res.status(400).json({ detail: 'Resume text is required' });
  }

  if (isGeminiConfigured()) {
    try {
      const historyText = conversation
        .slice(-6)
        .map((c) => `${c.role === 'user' ? 'Candidate' : 'Interviewer'}: ${c.content}`)
        .join('\n');
      const { text, model } = await generateWithGemini({
        systemInstruction:
          'You are a concise technical interviewer auditing a candidate resume. Ask exactly one focused, specific follow-up question (1-2 sentences, plain text only, no preamble) based on their resume and prior conversation.',
        prompt: `Resume:\n${String(resume_text).slice(0, 3000)}\n\n${historyText ? `Conversation so far:\n${historyText}\n\nAsk the next question.` : 'Ask the first audit question.'}`,
      });
      if (text) {
        return res.json({ question: text, local_model: true, model });
      }
    } catch (err) {
      const statusCode = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 502;
      return res.status(statusCode).json({ detail: err?.message || 'Gemini API request failed.' });
    }
  }

  if (isOllamaConfigured()) {
    try {
      const historyText = conversation
        .slice(-6)
        .map((c) => `${c.role === 'user' ? 'Candidate' : 'Interviewer'}: ${c.content}`)
        .join('\n');
      const prompt = [
        {
          role: 'system',
          content:
            'You are a concise technical interviewer auditing a candidate resume. Ask exactly one focused, specific follow-up question (1-2 sentences, plain text only, no preamble) based on their resume and prior conversation.',
        },
        {
          role: 'user',
          content: `Resume:\n${String(resume_text).slice(0, 3000)}\n\n${historyText ? `Conversation so far:\n${historyText}\n\nAsk the next question.` : 'Ask the first audit question.'}`,
        },
      ];
      const { content, model } = await chatWithOllama(prompt);
      if (content) {
        return res.json({ question: content, local_model: true, model });
      }
    } catch (err) {
      console.warn('Ollama resume audit fallback triggered:', err.message);
    }
  }

  const answered = conversation.filter((c) => c.role === 'user').length;
  const skills = String(resume_text).match(
    /\b(Python|JavaScript|React|SQL|FastAPI|Django|Docker|AWS|Git|Machine Learning|NLP|Node\.js|TypeScript)\b/gi
  ) || [];
  let question;
  if (answered === 0) {
    question = 'What did you personally do in the most recent experience or project listed on your resume?';
  } else if (skills.length > 0) {
    const skill = skills[Math.min(answered - 1, skills.length - 1)];
    question = `Tell me about a specific problem you solved using ${skill} on your resume.`;
  } else {
    question = 'What was the most challenging responsibility described on your resume, and how did you handle it?';
  }
  res.json({
    question,
    local_model: false,
    model: getOllamaModel(),
  });
});

// ============================================================================
// Mock Interview
// ============================================================================
api.get('/interview/local-status', (_req, res) => {
  if (isGeminiConfigured()) {
    return res.json({
      available: true,
      model: getGeminiModel(),
      url: 'gemini-api',
    });
  }
  res.json({
    available: isOllamaConfigured(),
    model: getOllamaModel(),
    url: getOllamaHost(),
  });
});

api.post('/interview/start', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });

  const roleTarget = req.body?.role_target || 'General';
  const bank = readJsonData('interview_questions.json', {});
  const roleKey = String(roleTarget).toLowerCase();
  const roleQuestions = bank[roleKey] || bank.general || [];
  const selected = sampleArray(roleQuestions, 5);

  const session = {
    id: store.nextId.interview++,
    student_id: student.id,
    role_target: roleTarget,
    transcript: [{ questions: selected }],
    scores: {},
    status: 'in_progress',
    current_question_index: 0,
    created_at: new Date().toISOString(),
  };
  store.interviewSessions.push(session);

  res.json({
    session_id: session.id,
    role_target: roleTarget,
    total_questions: selected.length,
    current_question: selected.length
      ? {
          index: 0,
          question: selected[0].question,
          category: selected[0].category || 'General',
        }
      : null,
  });
});

api.post('/interview/:sessionId/answer', requireAuth, (req, res) => {
  const session = store.interviewSessions.find((s) => s.id === Number(req.params.sessionId));
  if (!session) return res.status(404).json({ detail: 'Interview session not found' });
  if (session.status !== 'in_progress') {
    return res.status(400).json({ detail: 'Interview session is already completed' });
  }

  const questions = session.transcript[0]?.questions || [];
  const idx = session.current_question_index;
  if (idx >= questions.length) {
    return res.status(400).json({ detail: 'All questions answered' });
  }

  const currentQ = questions[idx];
  const answer = String(req.body?.answer || '');
  const analysis = analyzeInterviewAnswer(answer, currentQ);

  session.transcript.push({
    question_index: idx,
    question: currentQ.question,
    answer,
    scores: analysis,
  });
  session.current_question_index = idx + 1;

  const is_complete = idx + 1 >= questions.length;
  let next_question = null;
  if (is_complete) {
    session.status = 'completed';
    const records = session.transcript.filter((t) => t.scores);
    if (records.length) {
      const avg = (k) => Number((records.reduce((a, r) => a + r.scores[k], 0) / records.length).toFixed(1));
      const avgScores = {
        relevance: avg('relevance'),
        completeness: avg('completeness'),
        grammar: avg('grammar'),
        filler_score: avg('filler_score'),
        overall: avg('overall'),
      };
      session.scores = avgScores;
      const student = getStudentForUser(req.user);
      if (student) recalculateReadiness(student.id, { interview_pct: avgScores.overall });
    }
  } else {
    const nextQ = questions[idx + 1];
    next_question = {
      index: idx + 1,
      question: nextQ.question,
      category: nextQ.category || 'General',
    };
  }

  res.json({
    answer_analysis: analysis,
    is_complete,
    next_question,
    questions_remaining: questions.length - idx - 1,
  });
});

api.get('/interview/:sessionId/report', requireAuth, (req, res) => {
  const session = store.interviewSessions.find((s) => s.id === Number(req.params.sessionId));
  if (!session) return res.status(404).json({ detail: 'Interview session not found' });
  res.json({
    id: session.id,
    role_target: session.role_target,
    status: session.status,
    scores: session.scores,
    transcript: session.transcript,
    created_at: session.created_at,
  });
});

api.get('/interview/my-sessions', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.json([]);
  const list = store.interviewSessions
    .filter((s) => s.student_id === student.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 10)
    .map((s) => ({
      id: s.id,
      role_target: s.role_target,
      status: s.status,
      scores: s.scores,
      created_at: s.created_at,
    }));
  res.json(list);
});

// ============================================================================
// Group Discussion (GD) Simulator
// ============================================================================
api.get('/gd/topics', (_req, res) => {
  const topics = readJsonData('gd_topics.json', []);
  res.json(topics.map((t, i) => ({ id: i, topic: t.topic, description: t.description || '' })));
});

api.post('/gd/analyze-company', requireAuth, async (req, res) => {
  const companyName = String(req.body?.company_name || '').trim();
  if (!companyName) return res.status(400).json({ detail: 'Company name is required' });

  if (isGeminiConfigured()) {
    try {
      const { text, model } = await generateWithGemini({
        systemInstruction:
          'Generate one campus placement group discussion topic and exactly 3 concise technical collaboration points tailored to the given company.',
        prompt: `Company name: ${companyName}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING, description: 'Discussion prompt for the group.' },
            points: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Three concise technical collaboration talking points.',
            },
          },
          required: ['topic', 'points'],
        },
      });
      const parsed = JSON.parse(text || '{}');
      if (parsed?.topic && Array.isArray(parsed?.points) && parsed.points.length >= 3) {
        return res.json({
          company_name: companyName,
          topic: String(parsed.topic).trim(),
          points: parsed.points.slice(0, 3).map((p) => String(p).trim()),
          local_model: true,
          model,
        });
      }
      return res.status(502).json({ detail: 'Gemini returned an unexpected response format.' });
    } catch (err) {
      const statusCode = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 502;
      return res.status(statusCode).json({ detail: err?.message || 'Gemini API request failed.' });
    }
  }

  if (isOllamaConfigured()) {
    try {
      const { content, model } = await chatWithOllama(
        [
          {
            role: 'system',
            content:
              'Return valid JSON only with keys "topic" (string) and "points" (array of exactly 3 concise strings) for a campus placement group discussion about engineering collaboration at the named company.',
          },
          {
            role: 'user',
            content: `Company name: ${companyName}`,
          },
        ],
        { format: 'json' }
      );
      const parsed = JSON.parse(content);
      if (parsed?.topic && Array.isArray(parsed?.points) && parsed.points.length >= 3) {
        return res.json({
          company_name: companyName,
          topic: String(parsed.topic).trim(),
          points: parsed.points.slice(0, 3).map((p) => String(p).trim()),
          local_model: true,
          model,
        });
      }
    } catch (err) {
      console.warn('Ollama GD company analysis fallback triggered:', err.message);
    }
  }

  res.json({
    company_name: companyName,
    topic: `How should teams prepare for technical collaboration at ${companyName}?`,
    points: [
      'Design clear ownership and communication across engineering teams.',
      'Balance delivery speed with security, testing, and reliability.',
      'Use measurable feedback to improve collaboration and product outcomes.',
    ],
    local_model: false,
    model: getOllamaModel(),
  });
});

api.post('/gd/start', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });

  const topics = readJsonData('gd_topics.json', []);
  const { topic, description, points } = req.body || {};
  let topicData;
  if (points && topic) {
    topicData = {
      topic,
      description: description || 'Explore technical collaboration and engineering practices.',
      keywords: points,
      participants: {
        'AI Engineering Lead': { talking_points: points },
        'AI Product Partner': { talking_points: [...points].reverse() },
      },
    };
  } else if (topic) {
    topicData = topics.find((t) => t.topic.toLowerCase() === String(topic).toLowerCase()) || topics[0];
  } else {
    topicData = topics[Math.floor(Math.random() * topics.length)];
  }
  if (!topicData) return res.status(500).json({ detail: 'No GD topics available' });

  const participants = Object.keys(topicData.participants || {});
  const opener = participants[0] || 'AI Participant 1';
  const openingPoints = topicData.participants?.[opener]?.talking_points || [];
  const openingText =
    openingPoints[0] ||
    `Let me start this discussion on '${topicData.topic}'. I believe this is an important topic that affects many aspects of our society.`;

  const transcript = [{ speaker: opener, text: openingText, turn: 0 }];
  const session = {
    id: store.nextId.gd++,
    student_id: student.id,
    topic: topicData.topic,
    topicData,
    transcript,
    scores: {},
    status: 'in_progress',
    current_turn: 1,
    max_turns: 8,
    created_at: new Date().toISOString(),
  };
  store.gdSessions.push(session);

  res.json({
    session_id: session.id,
    topic: topicData.topic,
    description: topicData.description || '',
    participants,
    max_turns: session.max_turns,
    turns_remaining: session.max_turns - session.current_turn,
    transcript,
    your_turn: true,
  });
});

api.post('/gd/:sessionId/turn', requireAuth, async (req, res) => {
  const session = store.gdSessions.find((s) => s.id === Number(req.params.sessionId));
  if (!session) return res.status(404).json({ detail: 'GD session not found' });
  if (session.status !== 'in_progress') {
    return res.status(400).json({ detail: 'GD session is already completed' });
  }

  const topics = readJsonData('gd_topics.json', []);
  const topicData = session.topicData || topics.find((t) => t.topic === session.topic) || {};

  session.transcript.push({
    speaker: 'student',
    text: String(req.body?.text || ''),
    turn: session.current_turn,
  });

  if (session.current_turn + 1 >= session.max_turns) {
    session.status = 'completed';
    session.current_turn += 1;
    const scores = analyzeGdSession(session.transcript, topicData);
    session.scores = scores;
    const student = getStudentForUser(req.user);
    if (student) recalculateReadiness(student.id, { gd_pct: scores.overall });
    return res.json({
      transcript: session.transcript,
      is_complete: true,
      scores,
    });
  }

  const participants = Object.keys(topicData.participants || {});
  const aiIdx = Math.floor(session.current_turn / 2) % Math.max(participants.length, 1);
  const aiName = participants[aiIdx] || 'AI Participant';
  let aiResponse = '';

  if (isGeminiConfigured()) {
    try {
      const recent = session.transcript
        .slice(-5)
        .map((m) => `${m.speaker === 'student' ? 'Candidate' : m.speaker}: ${m.text}`)
        .join('\n');
      const { text } = await generateWithGemini({
        systemInstruction: `You are ${aiName} in a campus placement group discussion on "${session.topic}". Respond in 2 concise sentences building on or constructively challenging the last speaker. Plain text only.`,
        prompt: recent,
      });
      aiResponse = text;
    } catch (err) {
      const statusCode = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 502;
      return res.status(statusCode).json({ detail: err?.message || 'Gemini API request failed.' });
    }
  } else if (isOllamaConfigured()) {
    try {
      const recent = session.transcript
        .slice(-5)
        .map((m) => `${m.speaker === 'student' ? 'Candidate' : m.speaker}: ${m.text}`)
        .join('\n');
      const { content } = await chatWithOllama([
        {
          role: 'system',
          content: `You are ${aiName} in a campus placement group discussion on "${session.topic}". Respond in 2 concise sentences building on or constructively challenging the last speaker. Plain text only.`,
        },
        {
          role: 'user',
          content: recent,
        },
      ]);
      aiResponse = content;
    } catch (err) {
      console.warn('Ollama GD turn fallback triggered:', err.message);
    }
  }

  if (!aiResponse) {
    aiResponse = getAiGdResponse(topicData, aiName, session.current_turn);
  }

  session.transcript.push({
    speaker: aiName,
    text: aiResponse,
    turn: session.current_turn + 1,
  });
  session.current_turn += 2;

  res.json({
    transcript: session.transcript,
    is_complete: false,
    turns_remaining: session.max_turns - session.current_turn,
    your_turn: true,
  });
});

api.get('/gd/:sessionId/report', requireAuth, (req, res) => {
  const session = store.gdSessions.find((s) => s.id === Number(req.params.sessionId));
  if (!session) return res.status(404).json({ detail: 'GD session not found' });
  res.json({
    id: session.id,
    topic: session.topic,
    status: session.status,
    scores: session.scores,
    transcript: session.transcript,
    created_at: session.created_at,
  });
});

api.get('/gd/my-sessions', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.json([]);
  const list = store.gdSessions
    .filter((s) => s.student_id === student.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 10)
    .map((s) => ({
      id: s.id,
      topic: s.topic,
      status: s.status,
      scores: s.scores,
      created_at: s.created_at,
    }));
  res.json(list);
});

// ============================================================================
// Aptitude & Learning Hub
// ============================================================================
function loadAptitudeBank() {
  return readJsonData('aptitude_questions.json', {});
}

function safeQuestion(q, includeAnswers = false) {
  const out = {};
  for (const key of [
    'id', 'subject_id', 'topic_id', 'subtopic', 'question', 'options',
    'difficulty', 'question_type', 'estimated_seconds', 'exam_tags', 'provenance',
  ]) {
    if (q[key] !== undefined) out[key] = q[key];
  }
  if (includeAnswers) {
    out.correct_answer = q.correct_answer;
    out.explanation = q.explanation || '';
    out.solution_steps = q.solution_steps || [];
  }
  return out;
}

function formatLearningAttempt(attempt, bank) {
  const byId = new Map(bank.map((q) => [q.id, q]));
  const submitted = attempt.answers || {};
  const review = [];
  for (const qId of attempt.question_ids || []) {
    const q = byId.get(qId);
    if (!q) continue;
    const selected = submitted[qId] ?? null;
    const isCorrect =
      selected !== null &&
      String(selected).trim().toLowerCase() === String(q.correct_answer).trim().toLowerCase();
    review.push({
      ...safeQuestion(q, true),
      selected_answer: selected,
      is_correct: isCorrect,
    });
  }
  return {
    id: attempt.id,
    subject_id: attempt.subject_id,
    topic_id: attempt.topic_id,
    mode: attempt.mode,
    score: attempt.score,
    total: attempt.total,
    accuracy: Number(((attempt.score / Math.max(attempt.total, 1)) * 100).toFixed(1)),
    time_taken_seconds: attempt.time_taken_seconds,
    created_at: attempt.created_at,
    review,
  };
}

function computeLearningProgress(studentId) {
  const bankRaw = loadAptitudeBank();
  const catalog = getCatalog(bankRaw);
  const attempts = store.aptitudeLearningAttempts
    .filter((a) => a.student_id === studentId)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const studyLogs = store.aptitudeStudyLogs.filter((l) => l.student_id === studentId);

  const questions_attempted = attempts.reduce((acc, a) => acc + a.total, 0);
  const correct_answers = attempts.reduce((acc, a) => acc + a.score, 0);
  const accuracy = questions_attempted ? Number(((correct_answers / questions_attempted) * 100).toFixed(1)) : 0;

  const topicStats = new Map();
  const daily = new Map();
  const getStats = (tid) => {
    if (!topicStats.has(tid)) topicStats.set(tid, { attempts: 0, questions: 0, correct: 0, seconds: 0 });
    return topicStats.get(tid);
  };
  const getDaily = (day) => {
    if (!daily.has(day)) daily.set(day, { questions_attempted: 0, study_seconds: 0 });
    return daily.get(day);
  };

  for (const attempt of attempts) {
    if (attempt.topic_id) {
      const s = getStats(attempt.topic_id);
      s.attempts += 1;
      s.questions += attempt.total;
      s.correct += attempt.score;
      s.seconds += attempt.time_taken_seconds;
    }
    const day = attempt.created_at ? attempt.created_at.slice(0, 10) : 'unknown';
    getDaily(day).questions_attempted += attempt.total;
  }

  for (const log of studyLogs) {
    getStats(log.topic_id).seconds += log.duration_seconds;
    const day = log.created_at ? log.created_at.slice(0, 10) : 'unknown';
    getDaily(day).study_seconds += log.duration_seconds;
  }

  const topicMap = new Map();
  for (const subject of catalog) {
    for (const topic of subject.topics) {
      topicMap.set(topic.id, { ...topic, subject_name: subject.name });
    }
  }

  const topic_progress = [];
  for (const [topicId, topic] of topicMap.entries()) {
    const s = topicStats.get(topicId) || { attempts: 0, questions: 0, correct: 0, seconds: 0 };
    const topicAcc = s.questions ? Number(((s.correct / s.questions) * 100).toFixed(1)) : 0;
    const completed = s.questions >= 5 && topicAcc >= 70;
    topic_progress.push({
      topic_id: topicId,
      topic_name: topic.name,
      subject_id: topic.subject_id,
      subject_name: topic.subject_name,
      attempts: s.attempts,
      questions_attempted: s.questions,
      accuracy: topicAcc,
      completion_percentage: Math.min(80, s.questions * 16) + (completed ? 20 : 0),
      time_spent_seconds: s.seconds,
      status: completed ? 'completed' : s.questions ? 'in_progress' : 'not_started',
    });
  }

  const subject_progress = catalog.map((subject) => {
    const sTopics = topic_progress.filter((t) => t.subject_id === subject.id);
    const sQuestions = sTopics.reduce((acc, t) => acc + t.questions_attempted, 0);
    const sCorrect = sTopics.reduce((acc, t) => acc + (topicStats.get(t.topic_id)?.correct || 0), 0);
    return {
      subject_id: subject.id,
      subject_name: subject.name,
      questions_attempted: sQuestions,
      accuracy: sQuestions ? Number(((sCorrect / sQuestions) * 100).toFixed(1)) : 0,
      completed_topics: sTopics.filter((t) => t.status === 'completed').length,
      topics_in_progress: sTopics.filter((t) => t.status === 'in_progress').length,
    };
  });

  const weak_topics = topic_progress.filter((t) => t.questions_attempted >= 5 && t.accuracy < 50);
  const weakest = topic_progress
    .filter((t) => t.questions_attempted >= 5)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 5);

  const recommendations = weakest.map((topic) => ({
    ...topic,
    recommendation:
      topic.accuracy < 50
        ? 'Review concepts and try easier questions.'
        : topic.accuracy < 75
        ? 'Review worked examples and target medium questions.'
        : 'Try harder questions and a timed test.',
  }));

  if (!recommendations.length) {
    const nextTopic = topic_progress.find(
      (t) => t.questions_attempted < 5 && (topicMap.get(t.topic_id)?.question_count || 0) > 0
    );
    recommendations.push({
      ...(nextTopic || { topic_id: null }),
      recommendation:
        nextTopic && nextTopic.questions_attempted === 0
          ? 'Start this topic to build a performance history.'
          : nextTopic
          ? 'Keep practicing this topic; complete five questions to unlock evidence-based recommendations.'
          : 'Add questions to the bank to get a new personalized recommendation.',
    });
  }

  const recent_attempts = attempts.slice(0, 10).map((a) => ({
    id: a.id,
    topic_id: a.topic_id,
    subject_id: a.subject_id,
    mode: a.mode,
    score: a.score,
    total: a.total,
    accuracy: Number(((a.score / Math.max(a.total, 1)) * 100).toFixed(1)),
    time_taken_seconds: a.time_taken_seconds,
    created_at: a.created_at,
  }));

  const total_questions = catalog.reduce(
    (acc, s) => acc + s.topics.reduce((tAcc, t) => tAcc + t.question_count, 0),
    0
  );

  return {
    subjects: catalog,
    total_topics: catalog.reduce((acc, s) => acc + s.topics.length, 0),
    total_questions,
    completed_topics: topic_progress.filter((t) => t.status === 'completed').length,
    topics_in_progress: topic_progress.filter((t) => t.status === 'in_progress').length,
    questions_attempted,
    correct_answers,
    incorrect_answers: questions_attempted - correct_answers,
    total_attempts: attempts.length,
    accuracy,
    average_seconds_per_question: questions_attempted
      ? Number((attempts.reduce((acc, a) => acc + a.time_taken_seconds, 0) / questions_attempted).toFixed(1))
      : 0,
    study_time_seconds: studyLogs.reduce((acc, l) => acc + l.duration_seconds, 0),
    subject_progress,
    weak_topics,
    recommendations,
    topic_progress,
    daily_activity: [...daily.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-30)
      .map(([date, act]) => ({ date, ...act })),
    recent_attempts,
  };
}

api.post('/aptitude/explain-topic', async (req, res) => {
  const topic = String(req.body?.topic || '').trim();
  if (!topic) return res.status(422).json({ detail: 'Topic cannot be empty' });

  if (isGeminiConfigured()) {
    try {
      const { text } = await generateWithGemini({
        systemInstruction:
          'Explain the placement aptitude topic clearly in Markdown with three short sections: "### 1. Core Concept & Logic", "### 2. Key Formulas or Patterns", and "### 3. Practical IT Interview Example".',
        prompt: `Topic: ${topic}`,
      });
      if (text) {
        return res.json({ topic, explanation: text });
      }
    } catch (err) {
      const statusCode = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 502;
      return res.status(statusCode).json({ detail: err?.message || 'Gemini API request failed.' });
    }
  }

  if (isOllamaConfigured()) {
    try {
      const { content } = await chatWithOllama([
        {
          role: 'system',
          content:
            'Explain the placement aptitude topic clearly in Markdown with three short sections: "### 1. Core Concept & Logic", "### 2. Key Formulas or Patterns", and "### 3. Practical IT Interview Example".',
        },
        {
          role: 'user',
          content: `Topic: ${topic}`,
        },
      ]);
      if (content) {
        return res.json({ topic, explanation: content });
      }
    } catch (err) {
      console.warn('Ollama aptitude explain fallback triggered:', err.message);
    }
  }

  res.json({
    topic,
    explanation: `### 1. Core Concept & Logic\n${topic} evaluates structured problem solving and quantitative reasoning under time constraints. Break each problem into known values, constraints, and the target unknown before computing.\n\n### 2. Key Formulas or Patterns\n- Identify base quantities and units before substituting values.\n- Verify edge cases and eliminate contradictory multiple-choice options.\n\n### 3. Practical IT Interview Example\nRead the problem carefully, write down the relationship between variables, compute the intermediate ratio or rate, and double-check by plugging your answer back into the prompt.`,
  });
});

api.get('/aptitude/learning/catalog', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const p = computeLearningProgress(student.id);
  res.json({
    subjects: p.subjects,
    total_topics: p.total_topics,
    total_questions: p.total_questions,
    completed_topics: p.completed_topics,
    topics_in_progress: p.topics_in_progress,
    accuracy: p.accuracy,
    study_time_seconds: p.study_time_seconds,
    subject_progress: p.subject_progress,
    topic_progress: p.topic_progress,
    recommendations: p.recommendations,
    recent_attempts: p.recent_attempts,
    daily_activity: p.daily_activity,
  });
});

api.get('/aptitude/learning/topics/:topicId', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const bankRaw = loadAptitudeBank();
  const catalog = getCatalog(bankRaw);
  const topic = catalog.flatMap((s) => s.topics).find((t) => t.id === req.params.topicId);
  if (!topic) return res.status(404).json({ detail: 'Aptitude topic not found' });

  const bank = getEnrichedQuestions(bankRaw).filter((q) => q.topic_id === req.params.topicId);
  const progress = computeLearningProgress(student.id).topic_progress.find(
    (t) => t.topic_id === req.params.topicId
  ) || null;

  res.json({
    topic,
    lesson: getLesson(req.params.topicId, topic.name, bank),
    progress,
    question_count: bank.length,
  });
});

api.get('/aptitude/learning/questions', requireAuth, (req, res) => {
  const { subject_id, topic_id, difficulty, exam, mode = 'test', count = 20, question_ids } = req.query;
  const bankRaw = loadAptitudeBank();
  if (subject_id && !SUBJECTS.some((s) => s.id === subject_id)) {
    return res.status(422).json({ detail: 'Unknown aptitude subject' });
  }
  if (topic_id && !getCatalog(bankRaw).flatMap((s) => s.topics).some((t) => t.id === topic_id)) {
    return res.status(404).json({ detail: 'Aptitude topic not found' });
  }
  const validExams = new Set(['general-placement', 'tcs-nqt', 'infosys', 'wipro', 'accenture', 'other-service-based']);
  if (exam && !validExams.has(String(exam))) {
    return res.status(422).json({ detail: 'Unknown company or exam filter' });
  }

  let questions = getEnrichedQuestions(bankRaw);
  if (subject_id) questions = questions.filter((q) => q.subject_id === subject_id);
  if (topic_id) questions = questions.filter((q) => q.topic_id === topic_id);
  if (difficulty) questions = questions.filter((q) => q.difficulty === difficulty);
  if (exam) questions = questions.filter((q) => (q.exam_tags || []).includes(String(exam)));
  if (question_ids) {
    const requested = new Set(Array.isArray(question_ids) ? question_ids : [question_ids]);
    questions = questions.filter((q) => requested.has(q.id));
    if (questions.length !== requested.size) {
      return res.status(404).json({ detail: 'One or more aptitude questions were not found' });
    }
  }
  const selected = sampleArray(questions, Math.min(Number(count) || 20, 50));
  res.json(selected.map((q) => safeQuestion(q, mode === 'practice')));
});

api.post('/aptitude/learning/attempts', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });

  const {
    submission_token = crypto.randomUUID(),
    subject_id,
    topic_id = null,
    mode = 'practice',
    question_ids = [],
    answers = {},
    time_taken_seconds = 0,
  } = req.body || {};

  if (!SUBJECTS.some((s) => s.id === subject_id)) {
    return res.status(422).json({ detail: 'Unknown aptitude subject' });
  }

  const bank = getEnrichedQuestions(loadAptitudeBank());
  const previous = store.aptitudeLearningAttempts.find(
    (a) => a.student_id === student.id && a.submission_token === submission_token
  );
  if (previous) {
    return res.json(formatLearningAttempt(previous, bank));
  }

  if (new Set(question_ids).size !== question_ids.length) {
    return res.status(422).json({ detail: 'Question IDs must be unique' });
  }

  const lookup = new Map(bank.map((q) => [q.id, q]));
  const selected = [];
  for (const qId of question_ids) {
    const q = lookup.get(qId);
    if (!q || q.subject_id !== subject_id) {
      return res.status(422).json({ detail: 'Question does not belong to this subject' });
    }
    if (topic_id && q.topic_id !== topic_id) {
      return res.status(422).json({ detail: 'Question does not belong to this topic' });
    }
    selected.push(q);
  }

  const correct = selected.filter(
    (q) =>
      String(answers[q.id] || '').trim().toLowerCase() ===
      String(q.correct_answer).trim().toLowerCase()
  ).length;

  const attempt = {
    id: store.nextId.aptitudeLearningAttempt++,
    student_id: student.id,
    submission_token,
    subject_id,
    topic_id,
    mode,
    score: correct,
    total: selected.length,
    time_taken_seconds: Number(time_taken_seconds) || 0,
    question_ids,
    answers,
    created_at: new Date().toISOString(),
  };
  store.aptitudeLearningAttempts.push(attempt);

  const myAttempts = store.aptitudeLearningAttempts.filter((a) => a.student_id === student.id).slice(-3);
  if (myAttempts.length) {
    const avgPct =
      myAttempts.reduce((acc, a) => acc + (a.score / Math.max(a.total, 1)) * 100, 0) / myAttempts.length;
    recalculateReadiness(student.id, { aptitude_pct: Number(avgPct.toFixed(1)) });
  }

  res.json(formatLearningAttempt(attempt, bank));
});

api.get('/aptitude/learning/progress', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  res.json(computeLearningProgress(student.id));
});

api.post('/aptitude/learning/study-time', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const { submission_token, topic_id, duration_seconds } = req.body || {};
  const validTopic = getCatalog(loadAptitudeBank()).flatMap((s) => s.topics).some((t) => t.id === topic_id);
  if (!validTopic) return res.status(404).json({ detail: 'Aptitude topic not found' });

  const existing = store.aptitudeStudyLogs.find(
    (l) => l.student_id === student.id && l.submission_token === submission_token
  );
  if (!existing) {
    store.aptitudeStudyLogs.push({
      id: store.nextId.aptitudeStudyLog++,
      student_id: student.id,
      topic_id,
      submission_token,
      duration_seconds: Number(duration_seconds) || 1,
      created_at: new Date().toISOString(),
    });
  }
  res.status(201).json({ topic_id, recorded: !existing });
});

api.get('/aptitude/learning/attempts', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const offset = Number(req.query.offset) || 0;
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const bank = getEnrichedQuestions(loadAptitudeBank());
  const attempts = store.aptitudeLearningAttempts
    .filter((a) => a.student_id === student.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(offset, offset + limit);
  res.json(attempts.map((a) => formatLearningAttempt(a, bank)));
});

api.get('/aptitude/learning/bookmarks', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const bankMap = new Map(getEnrichedQuestions(loadAptitudeBank()).map((q) => [q.id, q]));
  const list = store.aptitudeBookmarks
    .filter((b) => b.student_id === student.id && bankMap.has(b.question_id))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map((b) => safeQuestion(bankMap.get(b.question_id), true));
  res.json(list);
});

api.post('/aptitude/learning/bookmarks', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const { question_id } = req.body || {};
  const found = getEnrichedQuestions(loadAptitudeBank()).some((q) => q.id === question_id);
  if (!found) return res.status(404).json({ detail: 'Aptitude question not found' });

  const existing = store.aptitudeBookmarks.find(
    (b) => b.student_id === student.id && b.question_id === question_id
  );
  if (!existing) {
    store.aptitudeBookmarks.push({
      id: store.nextId.aptitudeBookmark++,
      student_id: student.id,
      question_id,
      created_at: new Date().toISOString(),
    });
  }
  res.status(201).json({ question_id, bookmarked: true });
});

api.delete('/aptitude/learning/bookmarks/:questionId', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const idx = store.aptitudeBookmarks.findIndex(
    (b) => b.student_id === student.id && b.question_id === req.params.questionId
  );
  if (idx !== -1) store.aptitudeBookmarks.splice(idx, 1);
  res.json({ question_id: req.params.questionId, bookmarked: false });
});

api.get('/aptitude/categories', (_req, res) => {
  const bank = loadAptitudeBank();
  res.json(Object.entries(bank).map(([category, qs]) => ({ category, count: qs.length })));
});

api.get('/aptitude/questions', (req, res) => {
  const { category = 'quantitative', count = 10, difficulty } = req.query;
  const bank = loadAptitudeBank();
  let qs = bank[String(category)] || [];
  if (difficulty) qs = qs.filter((q) => q.difficulty === difficulty);
  const selected = sampleArray(qs, Number(count) || 10);
  res.json(
    selected.map((q) => ({
      id: q.id,
      question: q.question,
      options: q.options,
      category,
      difficulty: q.difficulty || 'medium',
    }))
  );
});

api.post('/aptitude/submit', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.status(400).json({ detail: 'Complete your student profile first' });
  const { category = 'quantitative', answers = {}, time_taken_seconds = 0 } = req.body || {};
  const bank = loadAptitudeBank();
  const qs = bank[category] || [];
  const lookup = new Map(qs.map((q) => [String(q.id), q]));

  let correct = 0;
  const total = Object.keys(answers).length;
  const correct_answers = {};
  const explanations = {};
  for (const [qId, ans] of Object.entries(answers)) {
    const q = lookup.get(String(qId));
    if (q) {
      correct_answers[qId] = q.correct_answer;
      explanations[qId] = q.explanation || '';
      if (ans === q.correct_answer) correct += 1;
    }
  }
  const percentage = Number(((correct / Math.max(total, 1)) * 100).toFixed(1));
  store.aptitudeAttempts.push({
    id: store.nextId.aptitudeAttempt++,
    student_id: student.id,
    category,
    score: correct,
    total,
    time_taken_seconds,
    answers,
    attempted_at: new Date().toISOString(),
  });

  const recent = store.aptitudeAttempts.filter((a) => a.student_id === student.id).slice(-3);
  if (recent.length) {
    const avgPct = recent.reduce((acc, a) => acc + (a.score / Math.max(a.total, 1)) * 100, 0) / recent.length;
    recalculateReadiness(student.id, { aptitude_pct: Number(avgPct.toFixed(1)) });
  }

  res.json({ score: correct, total, percentage, correct_answers, explanations });
});

api.get('/aptitude/my-attempts', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) return res.json([]);
  const list = store.aptitudeAttempts
    .filter((a) => a.student_id === student.id)
    .sort((a, b) => new Date(b.attempted_at) - new Date(a.attempted_at))
    .slice(0, 20)
    .map((a) => ({
      id: a.id,
      category: a.category,
      score: a.score,
      total: a.total,
      percentage: Number(((a.score / Math.max(a.total, 1)) * 100).toFixed(1)),
      time_taken_seconds: a.time_taken_seconds,
      attempted_at: a.attempted_at,
    }));
  res.json(list);
});

// ============================================================================
// Readiness
// ============================================================================
api.get('/readiness/me', requireAuth, (req, res) => {
  const student = getStudentForUser(req.user);
  if (!student) {
    return res.json({ resume_pct: 0, interview_pct: 0, gd_pct: 0, aptitude_pct: 0, overall: 0 });
  }
  const readiness = store.readinessScores.find((r) => r.student_id === student.id);
  res.json(
    readiness || { resume_pct: 0, interview_pct: 0, gd_pct: 0, aptitude_pct: 0, overall: 0 }
  );
});

api.get('/readiness/:studentId', (req, res) => {
  const readiness = store.readinessScores.find((r) => r.student_id === Number(req.params.studentId));
  res.json(
    readiness || { resume_pct: 0, interview_pct: 0, gd_pct: 0, aptitude_pct: 0, overall: 0 }
  );
});

// ============================================================================
// TPO Mail
// ============================================================================
api.get('/mail/students', requireRole('tpo'), (_req, res) => {
  const rows = store.users
    .filter((u) => u.role === 'student')
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
    .map((user) => {
      const student = store.students.find((s) => s.user_id === user.id);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        branch: student?.branch || null,
        cgpa: student?.cgpa ?? null,
        phone: student?.phone || null,
      };
    });
  res.json(rows);
});

api.get('/mail/drives', requireRole('tpo'), (_req, res) => {
  const drives = store.drives
    .filter((d) => ['upcoming', 'active'].includes(d.status))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map((drive) => {
      const company = store.companies.find((c) => c.id === drive.company_id);
      return {
        id: drive.id,
        title: drive.title,
        company: company?.name || 'Unknown',
        package_lpa: company?.package_lpa ?? null,
        deadline: drive.deadline || null,
        status: drive.status,
      };
    });
  res.json(drives);
});

api.post('/mail/send', requireRole('tpo'), async (req, res) => {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || '').trim();
  if (!apiKey) {
    return res.status(503).json({ detail: 'Resend is not configured: set RESEND_API_KEY.' });
  }
  if (!fromEmail) {
    return res.status(503).json({
      detail: 'Resend is not configured: set RESEND_FROM_EMAIL to an address on a verified domain.',
    });
  }

  const { mode = 'custom', subject: rawSubject, message: rawMessage, drive_id, student_ids } = req.body || {};
  let subject = rawSubject || '';
  let message = rawMessage || '';

  if (mode === 'drive_announcement') {
    const drive = store.drives.find(
      (d) => d.id === Number(drive_id) && ['upcoming', 'active'].includes(d.status)
    );
    if (!drive) return res.status(404).json({ detail: 'Active or upcoming drive not found.' });
    const company = store.companies.find((c) => c.id === drive.company_id);
    subject = `Placement opportunity: ${drive.title}`;
    const deadline = drive.deadline
      ? new Date(drive.deadline).toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' })
      : 'To be announced';
    const pkg = company?.package_lpa != null ? `${company.package_lpa} LPA` : 'Not specified';
    message =
      `A placement opportunity is available with ${company?.name || 'Partner Company'}.\n\n` +
      `Drive: ${drive.title}\n` +
      `Package: ${pkg}\n` +
      `Application deadline: ${deadline}\n\n` +
      `Sign in to PlaceMentor AI to review the eligibility criteria and apply.`;
  }

  let recipients = store.users.filter((u) => u.role === 'student');
  if (Array.isArray(student_ids)) {
    const idSet = new Set(student_ids.map(Number));
    recipients = recipients.filter((u) => idSet.has(u.id));
    if (recipients.length !== idSet.size) {
      return res.status(404).json({ detail: 'One or more selected students were not found.' });
    }
  }
  if (!recipients.length) {
    return res.status(400).json({ detail: 'There are no student accounts to email.' });
  }

  const emails = recipients.map((student) => ({
    from: fromEmail,
    to: [student.email],
    subject,
    text: `Hello ${student.name},\n\n${message}\n\nTraining and Placement Office`,
  }));

  try {
    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(emails),
    });
    if (!response.ok) {
      return res.status(502).json({ detail: `Resend rejected the email batch (HTTP ${response.status}).` });
    }
    const payload = await response.json();
    const sent = Array.isArray(payload.data)
      ? payload.data.filter((item) => item && !item.error).length
      : 0;
    res.json({ sent, recipients: emails.length, mode });
  } catch (error) {
    res.status(502).json({ detail: `Could not connect to Resend: ${error.message}` });
  }
});

api.use((_req, res) => {
  res.status(404).json({ detail: 'Not found' });
});

app.use('/api', api);

export default app;
