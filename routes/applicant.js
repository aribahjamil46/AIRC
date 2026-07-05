const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { requireLogin } = require('../middleware/auth');
const upload = require('../utils/upload');

// Applicant dashboard: assigned tasks + submission form per task + history
router.get('/dashboard', requireLogin, async (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');

  const userId = req.session.user.id;

  // Every task assigned to this applicant, with their latest submission (if any) for it
  const [tasks] = await pool.query(
    `SELECT
        t.id AS task_id, t.title, t.description, t.due_date, t.created_at AS task_created_at,
        ta.status AS assignment_status, ta.assigned_at,
        s.id AS submission_id, s.original_filename, s.file_size, s.note,
        s.admin_comment, s.rating, s.reviewed_at, s.submitted_at
     FROM task_assignments ta
     JOIN tasks t ON t.id = ta.task_id
     LEFT JOIN submissions s ON s.id = (
        SELECT s2.id FROM submissions s2
        WHERE s2.task_id = ta.task_id AND s2.user_id = ta.user_id
        ORDER BY s2.submitted_at DESC LIMIT 1
     )
     WHERE ta.user_id = ?
     ORDER BY (ta.status = 'pending') DESC, t.due_date IS NULL, t.due_date ASC, ta.assigned_at DESC`,
    [userId]
  );

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.assignment_status === 'submitted').length;

  res.render('applicant-dashboard', {
    title: 'My Dashboard',
    currentUser: req.session.user,
    tasks,
    totalTasks,
    completedTasks,
    error: req.flash('error'),
    success: req.flash('success')
  });
});

// Applicant progress page: attendance + overall rating + completion summary
router.get('/progress', requireLogin, async (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');

  const userId = req.session.user.id;

  const [[ratingRow]] = await pool.query(
    `SELECT ROUND(AVG(rating), 2) AS overall_rating, COUNT(rating) AS rated_count
     FROM submissions WHERE user_id = ? AND rating IS NOT NULL`,
    [userId]
  );

  const [[taskStats]] = await pool.query(
    `SELECT COUNT(*) AS total, SUM(status = 'submitted') AS completed
     FROM task_assignments WHERE user_id = ?`,
    [userId]
  );

  const [[attendanceStats]] = await pool.query(
    `SELECT
        COUNT(*) AS total_marked,
        SUM(status = 'present') AS present_count,
        SUM(status = 'absent') AS absent_count,
        SUM(status = 'leave') AS leave_count
     FROM attendance WHERE user_id = ?`,
    [userId]
  );

  const [recentAttendance] = await pool.query(
    `SELECT date, status FROM attendance WHERE user_id = ? ORDER BY date DESC LIMIT 14`,
    [userId]
  );

  const attendancePct = attendanceStats.total_marked > 0
    ? Math.round((attendanceStats.present_count / attendanceStats.total_marked) * 100)
    : null;

  res.render('applicant-progress', {
    title: 'My Progress',
    currentUser: req.session.user,
    overallRating: ratingRow.overall_rating,
    ratedCount: ratingRow.rated_count,
    taskTotal: taskStats.total || 0,
    taskCompleted: taskStats.completed || 0,
    attendanceStats,
    attendancePct,
    recentAttendance
  });
});

// Handle zip upload for a specific assigned task
router.post('/submit', requireLogin, (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');

  upload.single('zipfile')(req, res, async (err) => {
    if (err) {
      req.flash('error', err.message || 'Upload failed.');
      return res.redirect('/dashboard');
    }
    if (!req.file) {
      req.flash('error', 'Please choose a .zip file to submit.');
      return res.redirect('/dashboard');
    }

    const taskId = parseInt(req.body.task_id, 10);
    const userId = req.session.user.id;

    if (!taskId) {
      fs.unlink(req.file.path, () => {});
      req.flash('error', 'No task selected for this submission.');
      return res.redirect('/dashboard');
    }

    try {
      // Confirm this task is actually assigned to this applicant
      const [assignment] = await pool.query(
        `SELECT id FROM task_assignments WHERE task_id = ? AND user_id = ?`,
        [taskId, userId]
      );
      if (assignment.length === 0) {
        fs.unlink(req.file.path, () => {});
        req.flash('error', "That task isn't assigned to you.");
        return res.redirect('/dashboard');
      }

      await pool.query(
        `INSERT INTO submissions (user_id, task_id, original_filename, stored_filename, file_size, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          userId,
          taskId,
          req.file.originalname,
          req.file.filename,
          req.file.size,
          (req.body.note || '').trim()
        ]
      );

      await pool.query(
        `UPDATE task_assignments SET status = 'submitted' WHERE task_id = ? AND user_id = ?`,
        [taskId, userId]
      );

      req.flash('success', 'Your work was submitted successfully!');
    } catch (dbErr) {
      console.error(dbErr);
      fs.unlink(req.file.path, () => {});
      req.flash('error', 'Something went wrong saving your submission. Please try again.');
    }

    res.redirect('/dashboard');
  });
});

// Applicant downloading their OWN previously submitted file
router.get('/submission/:id/download', requireLogin, async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM submissions WHERE id = ? AND user_id = ?',
    [req.params.id, req.session.user.id]
  );
  const submission = rows[0];
  if (!submission) return res.status(404).send('Submission not found.');

  const filePath = path.join(__dirname, '..', 'uploads', submission.stored_filename);
  res.download(filePath, submission.original_filename);
});

module.exports = router;
