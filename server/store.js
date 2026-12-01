import bcrypt from 'bcryptjs';

const now = Date.now();
const dayMs = 24 * 60 * 60 * 1000;
const isoOffset = (days) => new Date(now + days * dayMs).toISOString();
const dateOffset = (days) => new Date(now + days * dayMs).toISOString().slice(0, 10);

export const store = {
  users: [],
  students: [],
  companies: [],
  drives: [],
  registrations: [],
  readinessScores: [],
  notifications: [],
  announcements: [],
  resumeScores: [],
  interviewSessions: [],
  gdSessions: [],
  aptitudeAttempts: [],
  aptitudeLearningAttempts: [],
  aptitudeBookmarks: [],
  aptitudeStudyLogs: [],
  nextId: {
    user: 1,
    student: 1,
    company: 1,
    drive: 1,
    registration: 1,
    readiness: 1,
    notification: 1,
    announcement: 1,
    resumeScore: 1,
    interview: 1,
    gd: 1,
    aptitudeAttempt: 1,
    aptitudeLearningAttempt: 1,
    aptitudeBookmark: 1,
    aptitudeStudyLog: 1,
  },
};

export function seedStore() {
  if (store.users.length > 0) return;

  const defaultHash = bcrypt.hashSync('password123', 8);

  // 1. TPO user
  const tpoUser = {
    id: store.nextId.user++,
    name: 'Admin TPO',
    email: 'tpo@placementor.ai',
    password_hash: defaultHash,
    role: 'tpo',
    created_at: new Date().toISOString(),
  };
  store.users.push(tpoUser);

  // 2. Student users & profiles
  const seedStudents = [
    { name: 'Rahul Sharma', email: 'rahul@example.com', roll: 'CS2001', branch: 'Computer Science', cgpa: 8.5 },
    { name: 'Priya Patel', email: 'priya@example.com', roll: 'CS2002', branch: 'Computer Science', cgpa: 9.1 },
    { name: 'Heyrock', email: 'heyrock13@gmail.com', roll: 'CS2003', branch: 'Computer Science', cgpa: 8.0 },
    { name: 'Amit Kumar', email: 'amit@example.com', roll: 'IT2001', branch: 'Information Technology', cgpa: 7.8 },
    { name: 'Neha Singh', email: 'neha@example.com', roll: 'EC2001', branch: 'Electronics', cgpa: 8.2 },
    { name: 'Vikram Reddy', email: 'vikram@example.com', roll: 'ME2001', branch: 'Mechanical', cgpa: 7.5 },
  ];

  const createdStudents = [];
  seedStudents.forEach((data, i) => {
    const user = {
      id: store.nextId.user++,
      name: data.name,
      email: data.email,
      password_hash: defaultHash,
      role: 'student',
      created_at: new Date().toISOString(),
    };
    store.users.push(user);

    const student = {
      id: store.nextId.student++,
      user_id: user.id,
      roll_no: data.roll,
      branch: data.branch,
      cgpa: data.cgpa,
      phone: `987654321${i}`,
      resume_url: null,
    };
    store.students.push(student);
    createdStudents.push(student);

    const resume_pct = 75.0 + i * 2;
    const interview_pct = 80.0 - i;
    const gd_pct = 70.0 + i * 3;
    const aptitude_pct = 85.0 - i * 2;
    const overall = Number(
      (resume_pct * 0.3 + interview_pct * 0.3 + gd_pct * 0.2 + aptitude_pct * 0.2).toFixed(1)
    );
    store.readinessScores.push({
      id: store.nextId.readiness++,
      student_id: student.id,
      resume_pct,
      interview_pct,
      gd_pct,
      aptitude_pct,
      overall,
      updated_at: new Date().toISOString(),
    });
  });

  // 3. Companies
  const companiesData = [
    {
      name: 'TechCorp Solutions',
      description: 'Leading provider of enterprise software solutions.',
      package_lpa: 12.5,
      visit_date: dateOffset(15),
      website: 'https://techcorp.example.com',
    },
    {
      name: 'DataSystems Inc',
      description: 'Pioneers in big data analytics and machine learning.',
      package_lpa: 15.0,
      visit_date: dateOffset(20),
      website: 'https://datasystems.example.com',
    },
    {
      name: 'Global Finance Bank',
      description: 'International banking and financial services.',
      package_lpa: 18.0,
      visit_date: dateOffset(5),
      website: 'https://gfb.example.com',
    },
    {
      name: 'Innovatech',
      description: 'Fast-growing startup in the AI space.',
      package_lpa: 8.0,
      visit_date: dateOffset(-5),
      website: 'https://innovatech.example.com',
    },
  ];

  const createdCompanies = companiesData.map((c) => {
    const company = {
      id: store.nextId.company++,
      ...c,
      created_at: new Date().toISOString(),
    };
    store.companies.push(company);
    return company;
  });

  // 4. Drives
  const drivesData = [
    {
      company_id: createdCompanies[0].id,
      title: 'Software Engineer - Campus Recruitment',
      description: 'Looking for passionate developers for our core product team.',
      job_description: 'Full stack development using React and Python. Understanding of databases required.',
      rounds: ['Aptitude', 'Technical Interview', 'HR Interview'],
      eligibility_criteria: { min_cgpa: 7.0, branches: ['Computer Science', 'Information Technology'] },
      deadline: isoOffset(10),
      status: 'active',
    },
    {
      company_id: createdCompanies[1].id,
      title: 'Data Analyst Role',
      description: 'Join our data science team.',
      job_description: null,
      rounds: ['Aptitude', 'Coding Task', 'Technical Interview', 'HR Interview'],
      eligibility_criteria: { min_cgpa: 8.0 },
      deadline: isoOffset(15),
      status: 'upcoming',
    },
    {
      company_id: createdCompanies[2].id,
      title: 'Technology Analyst',
      description: 'Technology role in investment banking.',
      job_description: null,
      rounds: ['Aptitude', 'GD', 'Technical Interview', 'HR Interview'],
      eligibility_criteria: { min_cgpa: 8.5, branches: ['Computer Science', 'Information Technology', 'Electronics'] },
      deadline: isoOffset(2),
      status: 'active',
    },
    {
      company_id: createdCompanies[3].id,
      title: 'Frontend Developer',
      description: 'React JS developer role.',
      job_description: null,
      rounds: ['Technical Task', 'Technical Interview'],
      eligibility_criteria: { min_cgpa: 6.5 },
      deadline: isoOffset(-1),
      status: 'completed',
    },
  ];

  const createdDrives = drivesData.map((d) => {
    const drive = {
      id: store.nextId.drive++,
      ...d,
      created_at: new Date().toISOString(),
    };
    store.drives.push(drive);
    return drive;
  });

  // 5. Registrations
  const regsData = [
    { student_id: createdStudents[0].id, drive_id: createdDrives[0].id, status: 'shortlisted', current_round: 'Technical Interview' },
    { student_id: createdStudents[0].id, drive_id: createdDrives[2].id, status: 'applied', current_round: null },
    { student_id: createdStudents[1].id, drive_id: createdDrives[0].id, status: 'applied', current_round: null },
    { student_id: createdStudents[1].id, drive_id: createdDrives[1].id, status: 'applied', current_round: null },
    { student_id: createdStudents[1].id, drive_id: createdDrives[2].id, status: 'shortlisted', current_round: 'GD' },
    { student_id: createdStudents[2].id, drive_id: createdDrives[0].id, status: 'rejected', current_round: null },
    { student_id: createdStudents[3].id, drive_id: createdDrives[2].id, status: 'applied', current_round: null },
    { student_id: createdStudents[0].id, drive_id: createdDrives[3].id, status: 'selected', current_round: null },
    { student_id: createdStudents[2].id, drive_id: createdDrives[3].id, status: 'selected', current_round: null },
  ];

  regsData.forEach((r) => {
    store.registrations.push({
      id: store.nextId.registration++,
      ...r,
      applied_at: new Date().toISOString(),
    });
  });

  // 6. Initial notification for Rahul
  store.notifications.push({
    id: store.nextId.notification++,
    user_id: createdStudents[0].user_id,
    title: 'Shortlisted for Technical Interview',
    message: "You have been shortlisted for 'Software Engineer - Campus Recruitment' at TechCorp Solutions.",
    type: 'warning',
    link: '/student/applications',
    read: false,
    created_at: new Date().toISOString(),
  });
}

export function recalculateReadiness(studentId, patch = {}) {
  let readiness = store.readinessScores.find((r) => r.student_id === studentId);
  if (!readiness) {
    readiness = {
      id: store.nextId.readiness++,
      student_id: studentId,
      resume_pct: 0,
      interview_pct: 0,
      gd_pct: 0,
      aptitude_pct: 0,
      overall: 0,
      updated_at: new Date().toISOString(),
    };
    store.readinessScores.push(readiness);
  }
  Object.assign(readiness, patch);
  readiness.overall = Number(
    (
      0.3 * readiness.resume_pct +
      0.3 * readiness.interview_pct +
      0.2 * readiness.gd_pct +
      0.2 * readiness.aptitude_pct
    ).toFixed(1)
  );
  readiness.updated_at = new Date().toISOString();
  return readiness;
}
