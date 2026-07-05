const express = require('express');
const router = express.Router();
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { requireAdmin } = require('../middleware/auth');

function generatePassword() {
  // Readable-ish random password, e.g. "k3f9-x82q"
  return crypto.randomBytes(4).toString('hex').match(/.{1,4}/g).join('-');
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// ============================================================
// Admin overview: all applicants with stats
// ============================================================
router.get('/admin', requireAdmin, async (req, res) => {
  const [applicants] = await pool.query(`
    SELECT u.id, u.name, u.email, u.track, u.created_at,
           COUNT(DISTINCT s.id) AS task_count,
           MAX(s.submitted_at) AS last_submission,
           ROUND(AVG(s.rating), 2) AS overall_rating,
           (SELECT COUNT(*) FROM attendance a WHERE a.user_id = u.id) AS attendance_marked,
           (SELECT COUNT(*) FROM attendance a WHERE a.user_id = u.id AND a.status = 'present') AS attendance_present
    FROM users u
    LEFT JOIN submissions s ON s.user_id = u.id
    WHERE u.role = 'applicant'
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `);

  applicants.forEach(a => {
    a.attendance_pct = a.attendance_marked > 0
      ? Math.round((a.attendance_present / a.attendance_marked) * 100)
      : null;
  });

  const [[{ total_submissions }]] = await pool.query(
    `SELECT COUNT(*) AS total_submissions FROM submissions`
  );

  res.render('admin-dashboard', {
    title: 'Admin Dashboard',
    currentUser: req.session.user,
    applicants,
    totalApplicants: applicants.length,
    totalSubmissions: total_submissions,
    newCredentials: req.session.newCredentials || null,
    error: req.flash('error'),
    success: req.flash('success')
  });

  delete req.session.newCredentials;
});

// ============================================================
// Add applicant
// ============================================================
router.get('/admin/add-applicant', requireAdmin, (req, res) => {
  res.render('admin-add-applicant', {
    title: 'Add Applicant',
    currentUser: req.session.user,
    error: req.flash('error')
  });
});

router.post('/admin/add-applicant', requireAdmin, async (req, res) => {
  const { name, email, track } = req.body;

  if (!name || !email) {
    req.flash('error', 'Name and email are required.');
    return res.redirect('/admin/add-applicant');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const plainPassword = generatePassword();

  try {
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing.length > 0) {
      req.flash('error', 'An account with that email already exists.');
      return res.redirect('/admin/add-applicant');
    }

    const hash = await bcrypt.hash(plainPassword, 10);
    await pool.query(
      'INSERT INTO users (name, email, password_hash, role, track) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), normalizedEmail, hash, 'applicant', (track || '').trim() || null]
    );

    req.session.newCredentials = { name: name.trim(), email: normalizedEmail, password: plainPassword };
    req.flash('success', `Applicant "${name.trim()}" added.`);
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Something went wrong adding this applicant.');
    res.redirect('/admin/add-applicant');
  }
});

// ============================================================
// Applicant detail — tasks, attendance, submissions, rating
// ============================================================
router.get('/admin/applicant/:id', requireAdmin, async (req, res) => {
  const [users] = await pool.query(
    "SELECT * FROM users WHERE id = ? AND role = 'applicant'",
    [req.params.id]
  );
  const applicant = users[0];
  if (!applicant) return res.status(404).send('Applicant not found.');

  const [submissions] = await pool.query(
    `SELECT s.*, t.title AS task_title
     FROM submissions s
     LEFT JOIN tasks t ON t.id = s.task_id
     WHERE s.user_id = ? ORDER BY s.submitted_at DESC`,
    [applicant.id]
  );

  const [assignedTasks] = await pool.query(
    `SELECT ta.status AS assignment_status, ta.assigned_at, t.id, t.title, t.due_date
     FROM task_assignments ta
     JOIN tasks t ON t.id = ta.task_id
     WHERE ta.user_id = ?
     ORDER BY ta.assigned_at DESC`,
    [applicant.id]
  );

  const [attendance] = await pool.query(
    `SELECT date, status FROM attendance WHERE user_id = ? ORDER BY date DESC LIMIT 30`,
    [applicant.id]
  );

  const [[attendanceStats]] = await pool.query(
    `SELECT COUNT(*) AS total_marked, SUM(status = 'present') AS present_count
     FROM attendance WHERE user_id = ?`,
    [applicant.id]
  );

  const [[ratingRow]] = await pool.query(
    `SELECT ROUND(AVG(rating), 2) AS overall_rating FROM submissions WHERE user_id = ? AND rating IS NOT NULL`,
    [applicant.id]
  );

  const attendancePct = attendanceStats.total_marked > 0
    ? Math.round((attendanceStats.present_count / attendanceStats.total_marked) * 100)
    : null;

  res.render('admin-applicant-detail', {
    title: applicant.name,
    currentUser: req.session.user,
    applicant,
    submissions,
    assignedTasks,
    attendance,
    attendancePct,
    attendanceMarked: attendanceStats.total_marked,
    overallRating: ratingRow.overall_rating,
    success: req.flash('success'),
    error: req.flash('error')
  });
});

router.post('/admin/applicant/:id/delete', requireAdmin, async (req, res) => {
  await pool.query("DELETE FROM users WHERE id = ? AND role = 'applicant'", [req.params.id]);
  req.flash('success', 'Applicant removed.');
  res.redirect('/admin');
});

// ============================================================
// Submission download + review (comment + rating)
// ============================================================
router.get('/admin/submission/:id/download', requireAdmin, async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM submissions WHERE id = ?', [req.params.id]);
  const submission = rows[0];
  if (!submission) return res.status(404).send('Submission not found.');

  const filePath = path.join(__dirname, '..', 'uploads', submission.stored_filename);
  res.download(filePath, submission.original_filename);
});

router.post('/admin/submission/:id/review', requireAdmin, async (req, res) => {
  const { comment, rating } = req.body;
  const ratingNum = rating ? parseInt(rating, 10) : null;

  if (ratingNum !== null && (ratingNum < 1 || ratingNum > 5)) {
    req.flash('error', 'Rating must be between 1 and 5.');
    return res.redirect('back');
  }

  const [rows] = await pool.query('SELECT * FROM submissions WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).send('Submission not found.');

  await pool.query(
    `UPDATE submissions
     SET admin_comment = ?, rating = ?, reviewed_at = NOW(), reviewed_by = ?
     WHERE id = ?`,
    [(comment || '').trim() || null, ratingNum, req.session.user.id, req.params.id]
  );

  req.flash('success', 'Review saved.');
  res.redirect(req.body.redirect_to || '/admin');
});

// ============================================================
// Tasks — create, list, detail (assign to one or many applicants)
// ============================================================
router.get('/admin/tasks', requireAdmin, async (req, res) => {
  const [tasks] = await pool.query(`
    SELECT t.*,
           COUNT(ta.id) AS assigned_count,
           SUM(ta.status = 'submitted') AS submitted_count
    FROM tasks t
    LEFT JOIN task_assignments ta ON ta.task_id = t.id
    GROUP BY t.id
    ORDER BY t.created_at DESC
  `);

  res.render('admin-tasks', {
    title: 'Tasks',
    currentUser: req.session.user,
    tasks,
    success: req.flash('success'),
    error: req.flash('error')
  });
});

router.get('/admin/tasks/new', requireAdmin, async (req, res) => {
  const [applicants] = await pool.query(
    "SELECT id, name, email, track FROM users WHERE role = 'applicant' ORDER BY name ASC"
  );

  res.render('admin-new-task', {
    title: 'New Task',
    currentUser: req.session.user,
    applicants,
    error: req.flash('error')
  });
});

router.post('/admin/tasks', requireAdmin, async (req, res) => {
  const { title, description, due_date } = req.body;
  let applicantIds = req.body.applicant_ids;

  if (!title || !title.trim()) {
    req.flash('error', 'Task title is required.');
    return res.redirect('/admin/tasks/new');
  }

  if (!applicantIds) applicantIds = [];
  if (!Array.isArray(applicantIds)) applicantIds = [applicantIds];
  applicantIds = applicantIds.map(id => parseInt(id, 10)).filter(Boolean);

  if (applicantIds.length === 0) {
    req.flash('error', 'Select at least one applicant to assign this task to.');
    return res.redirect('/admin/tasks/new');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      'INSERT INTO tasks (title, description, due_date) VALUES (?, ?, ?)',
      [title.trim(), (description || '').trim() || null, due_date || null]
    );
    const taskId = result.insertId;

    for (const userId of applicantIds) {
      await conn.query(
        'INSERT INTO task_assignments (task_id, user_id) VALUES (?, ?)',
        [taskId, userId]
      );
    }

    await conn.commit();
    req.flash('success', `Task "${title.trim()}" assigned to ${applicantIds.length} applicant(s).`);
    res.redirect('/admin/tasks');
  } catch (err) {
    await conn.rollback();
    console.error(err);
    req.flash('error', 'Something went wrong creating this task.');
    res.redirect('/admin/tasks/new');
  } finally {
    conn.release();
  }
});

router.get('/admin/tasks/:id', requireAdmin, async (req, res) => {
  const [taskRows] = await pool.query('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  const task = taskRows[0];
  if (!task) return res.status(404).send('Task not found.');

  const [assignments] = await pool.query(
    `SELECT ta.status AS assignment_status, ta.assigned_at,
            u.id AS user_id, u.name, u.email,
            s.id AS submission_id, s.original_filename, s.file_size, s.note,
            s.admin_comment, s.rating, s.reviewed_at, s.submitted_at
     FROM task_assignments ta
     JOIN users u ON u.id = ta.user_id
     LEFT JOIN submissions s ON s.id = (
        SELECT s2.id FROM submissions s2
        WHERE s2.task_id = ta.task_id AND s2.user_id = ta.user_id
        ORDER BY s2.submitted_at DESC LIMIT 1
     )
     WHERE ta.task_id = ?
     ORDER BY u.name ASC`,
    [task.id]
  );

  res.render('admin-task-detail', {
    title: task.title,
    currentUser: req.session.user,
    task,
    assignments,
    success: req.flash('success'),
    error: req.flash('error')
  });
});

router.post('/admin/tasks/:id/delete', requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
  req.flash('success', 'Task removed.');
  res.redirect('/admin/tasks');
});

// ============================================================
// Attendance — daily register across all applicants
// ============================================================
router.get('/admin/attendance', requireAdmin, async (req, res) => {
  const date = req.query.date || todayStr();

  const [applicants] = await pool.query(`
    SELECT u.id, u.name, u.email, a.status
    FROM users u
    LEFT JOIN attendance a ON a.user_id = u.id AND a.date = ?
    WHERE u.role = 'applicant'
    ORDER BY u.name ASC
  `, [date]);

  res.render('admin-attendance', {
    title: 'Attendance',
    currentUser: req.session.user,
    applicants,
    date,
    success: req.flash('success'),
    error: req.flash('error')
  });
});

router.post('/admin/attendance', requireAdmin, async (req, res) => {
  const { date } = req.body;

  if (!date) {
    req.flash('error', 'Missing date.');
    return res.redirect('/admin/attendance');
  }

  // Fields arrive as att_<userId>=present|absent|leave (flat keys, not
  // nested bracket notation — qs treats numeric bracket keys as array
  // indices and silently reorders/collapses them, corrupting the
  // user-id mapping for small numeric ids like 1, 2, 3...).
  const entries = Object.entries(req.body)
    .filter(([key]) => key.startsWith('att_'))
    .map(([key, status]) => [parseInt(key.slice(4), 10), status]);

  let savedCount = 0;

  for (const [userId, status] of entries) {
    if (!userId || !['present', 'absent', 'leave'].includes(status)) continue;

    try {
      await pool.query(
        `INSERT INTO attendance (user_id, date, status, marked_by)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), marked_by = VALUES(marked_by)`,
        [userId, date, status, req.session.user.id]
      );
      savedCount++;
    } catch (err) {
      console.error(`Failed to save attendance for user ${userId}:`, err.message);
    }
  }

  if (savedCount > 0) {
    req.flash('success', `Attendance saved for ${date}.`);
  } else {
    req.flash('error', 'No valid attendance entries were saved.');
  }

  res.redirect(`/admin/attendance?date=${date}`);
});

module.exports = router;
