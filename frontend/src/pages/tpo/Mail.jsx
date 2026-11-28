import { useEffect, useState } from 'react';
import { Mail, Megaphone, Send } from 'lucide-react';
import client from '../../api/client';

const MailPage = () => {
  const [mode, setMode] = useState('custom');
  const [drives, setDrives] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [minCgpa, setMinCgpa] = useState('');
  const [driveId, setDriveId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loadingDrives, setLoadingDrives] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const fetchMailData = async () => {
      try {
        const [driveResponse, studentResponse] = await Promise.all([
          client.get('/mail/drives'),
          client.get('/mail/students'),
        ]);
        setDrives(driveResponse.data);
        setStudents(studentResponse.data);
      } catch (requestError) {
        setError(requestError.response?.data?.detail || 'Unable to load TPO mail data.');
      } finally {
        setLoadingDrives(false);
        setLoadingStudents(false);
      }
    };
    fetchMailData();
  }, []);

  const branches = [...new Set(students.map((student) => student.branch).filter(Boolean))].sort();
  const visibleStudents = students.filter((student) => {
    const query = studentSearch.trim().toLowerCase();
    const matchesQuery = !query
      || student.name.toLowerCase().includes(query)
      || student.email.toLowerCase().includes(query);
    const matchesBranch = !branchFilter || student.branch === branchFilter;
    const matchesCgpa = !minCgpa || (student.cgpa != null && student.cgpa >= Number(minCgpa));
    return matchesQuery && matchesBranch && matchesCgpa;
  });

  const toggleStudent = (studentId) => {
    setSelectedStudentIds((current) => (
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId]
    ));
  };

  const toggleVisibleStudents = () => {
    const visibleIds = visibleStudents.map((student) => student.id);
    const allVisibleSelected = visibleIds.every((id) => selectedStudentIds.includes(id));
    setSelectedStudentIds((current) => (
      allVisibleSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])]
    ));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSending(true);
    setError('');
    setSuccess('');
    try {
      const payload = mode === 'custom'
        ? { mode, subject: subject.trim(), message: message.trim(), student_ids: selectedStudentIds }
        : { mode, drive_id: Number(driveId), student_ids: selectedStudentIds };
      const response = await client.post('/mail/send', payload);
      setSuccess(`Email sent to ${response.data.sent} of ${response.data.recipients} selected student${response.data.recipients === 1 ? '' : 's'}.`);
      setSelectedStudentIds([]);
      if (mode === 'custom') {
        setSubject('');
        setMessage('');
      }
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Email delivery failed. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const selectedDrive = drives.find((drive) => drive.id === Number(driveId));

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-in">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-ink">
          <Mail className="text-primary" /> Email Students
        </h1>
        <p className="mt-1 text-ink/60">Send a custom message or announce a placement drive to all students.</p>
      </header>

      <form className="card space-y-5" onSubmit={handleSubmit}>
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Choose recipients</h2>
              <p className="text-sm text-ink/60">
                {selectedStudentIds.length} selected of {students.length} students from the database
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleVisibleStudents}
              disabled={loadingStudents || visibleStudents.length === 0}
            >
              {visibleStudents.length > 0 && visibleStudents.every((student) => selectedStudentIds.includes(student.id))
                ? 'Deselect visible'
                : 'Select visible'}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium text-ink sm:col-span-1">
              Search
              <input
                className="input mt-1 w-full"
                placeholder="Name or email"
                value={studentSearch}
                disabled={loadingStudents}
                onChange={(event) => setStudentSearch(event.target.value)}
              />
            </label>
            <label className="text-sm font-medium text-ink">
              Branch
              <select className="input mt-1 w-full" value={branchFilter} disabled={loadingStudents} onChange={(event) => setBranchFilter(event.target.value)}>
                <option value="">All branches</option>
                {branches.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              Minimum CGPA
              <input
                className="input mt-1 w-full"
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={minCgpa}
                disabled={loadingStudents}
                onChange={(event) => {
                  const value = event.target.value;
                  setMinCgpa(value);
                  setSelectedStudentIds(
                    value
                      ? students
                        .filter((student) => student.cgpa != null && student.cgpa >= Number(value))
                        .map((student) => student.id)
                      : [],
                  );
                }}
                placeholder="Any"
              />
              <span className="mt-1 block text-xs font-normal text-ink/60">
                Automatically selects students with CGPA equal to or above this value.
              </span>
            </label>
          </div>
          <div className="max-h-64 overflow-auto rounded-lg border border-border">
            {loadingStudents ? (
              <p className="p-4 text-sm text-ink/60">Loading students...</p>
            ) : visibleStudents.length === 0 ? (
              <p className="p-4 text-sm text-ink/60">No students match these filters.</p>
            ) : (
              <ul className="divide-y divide-border">
                {visibleStudents.map((student) => (
                  <li key={student.id}>
                    <label className="flex cursor-pointer items-start gap-3 p-3 hover:bg-surface-secondary">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(student.id)}
                        onChange={() => toggleStudent(student.id)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-ink">{student.name}</span>
                        <span className="block truncate text-sm text-ink/60">{student.email}</span>
                        <span className="block text-xs text-ink/50">
                          {student.branch || 'Branch not set'} · CGPA: {student.cgpa ?? 'Not set'}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-ink">Email type</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4">
            <input
              type="radio"
              name="mail-mode"
              value="custom"
              checked={mode === 'custom'}
              onChange={() => setMode('custom')}
            />
            <span>
              <span className="block font-medium text-ink">Custom email</span>
              <span className="text-sm text-ink/60">Write a subject and message for all students.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4">
            <input
              type="radio"
              name="mail-mode"
              value="drive_announcement"
              checked={mode === 'drive_announcement'}
              onChange={() => setMode('drive_announcement')}
            />
            <span>
              <span className="block font-medium text-ink">Placement-drive announcement</span>
              <span className="text-sm text-ink/60">Email the drive details to all students.</span>
            </span>
          </label>
        </fieldset>

        {mode === 'custom' ? (
          <>
            <label className="block text-sm font-medium text-ink">
              Subject
              <input
                className="input mt-1 w-full"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                maxLength={200}
                required
              />
            </label>
            <label className="block text-sm font-medium text-ink">
              Message
              <textarea
                className="input mt-1 w-full"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={8}
                maxLength={10000}
                required
              />
            </label>
          </>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm font-medium text-ink">
              Placement drive
              <select
                className="input mt-1 w-full"
                value={driveId}
                onChange={(event) => setDriveId(event.target.value)}
                required
                disabled={loadingDrives || drives.length === 0}
              >
                <option value="">
                  {loadingDrives ? 'Loading drives...' : 'Select an upcoming or active drive'}
                </option>
                {drives.map((drive) => (
                  <option key={drive.id} value={drive.id}>{drive.title} — {drive.company}</option>
                ))}
              </select>
            </label>
            {selectedDrive && (
              <div className="rounded-lg bg-surface-secondary p-4 text-sm text-ink/70">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <Megaphone size={16} /> {selectedDrive.company}: {selectedDrive.title}
                </p>
                <p className="mt-1">
                  Package: {selectedDrive.package_lpa == null ? 'Not specified' : `${selectedDrive.package_lpa} LPA`}
                </p>
                <p>
                  Deadline: {selectedDrive.deadline ? new Date(selectedDrive.deadline).toLocaleDateString() : 'To be announced'}
                </p>
              </div>
            )}
          </div>
        )}

        <p className="text-sm text-ink/60">Each student receives a separate email; recipient addresses are not shared.</p>
        {error && <p className="text-sm text-alert" role="alert">{error}</p>}
        {success && <p className="text-sm text-success" role="status">{success}</p>}
        <div className="flex justify-end border-t border-border pt-4">
          <button className="btn btn-primary" type="submit" disabled={sending || selectedStudentIds.length === 0 || (mode === 'drive_announcement' && !driveId)}>
            <Send size={16} className="mr-2" />
            {sending ? 'Sending...' : `Send to ${selectedStudentIds.length || 'selected'} students`}
          </button>
        </div>
      </form>
    </div>
  );
};

export default MailPage;
