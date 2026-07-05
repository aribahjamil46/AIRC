-- ============================================================
-- AgenticAI Interns — Migration v2
-- Adds: tasks, task assignments, attendance log, and review
-- fields (comment/rating) on submissions.
--
-- Safe to run on your EXISTING database — it only adds new
-- tables/columns and does not touch your current users or
-- submissions data.
--
-- Run this in MySQL Workbench (or `mysql -u root -p agentic_ai_interns < db/migrate_v2.sql`)
-- ============================================================

USE agentic_ai_interns;

-- Task definitions created by the admin
CREATE TABLE IF NOT EXISTS tasks (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  title        VARCHAR(200) NOT NULL,
  description  TEXT,
  due_date     DATE DEFAULT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Which applicants a task has been assigned to, and whether
-- they've submitted for it yet
CREATE TABLE IF NOT EXISTS task_assignments (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  task_id      INT NOT NULL,
  user_id      INT NOT NULL,
  status       ENUM('pending', 'submitted') NOT NULL DEFAULT 'pending',
  assigned_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_task_user (task_id, user_id)
) ENGINE=InnoDB;

-- Daily attendance register
CREATE TABLE IF NOT EXISTS attendance (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  date        DATE NOT NULL,
  status      ENUM('present', 'absent', 'leave') NOT NULL DEFAULT 'present',
  marked_by   INT DEFAULT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE KEY uniq_user_date (user_id, date)
) ENGINE=InnoDB;

-- Link submissions to a task, and add admin review fields.
-- (task_id is nullable so any submissions made before this
-- update still work fine.)
--
-- Each column is added individually with a guard check first,
-- since "ADD COLUMN IF NOT EXISTS" only works on MySQL 8.0.29+
-- and isn't understood by older MySQL/MariaDB versions.
SET @col1 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='submissions' AND COLUMN_NAME='task_id');
SET @sql := IF(@col1 = 0, 'ALTER TABLE submissions ADD COLUMN task_id INT DEFAULT NULL AFTER user_id', 'SELECT "task_id already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col2 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='submissions' AND COLUMN_NAME='admin_comment');
SET @sql := IF(@col2 = 0, 'ALTER TABLE submissions ADD COLUMN admin_comment TEXT DEFAULT NULL', 'SELECT "admin_comment already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col3 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='submissions' AND COLUMN_NAME='rating');
SET @sql := IF(@col3 = 0, 'ALTER TABLE submissions ADD COLUMN rating TINYINT DEFAULT NULL', 'SELECT "rating already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col4 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='submissions' AND COLUMN_NAME='reviewed_at');
SET @sql := IF(@col4 = 0, 'ALTER TABLE submissions ADD COLUMN reviewed_at TIMESTAMP NULL DEFAULT NULL', 'SELECT "reviewed_at already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col5 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='submissions' AND COLUMN_NAME='reviewed_by');
SET @sql := IF(@col5 = 0, 'ALTER TABLE submissions ADD COLUMN reviewed_by INT DEFAULT NULL', 'SELECT "reviewed_by already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Add the foreign keys separately (MySQL versions before 8.0.29
-- don't support "ADD CONSTRAINT IF NOT EXISTS", so these are
-- wrapped to skip cleanly if already applied)
SET @fk_task := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = 'agentic_ai_interns'
    AND TABLE_NAME = 'submissions'
    AND CONSTRAINT_NAME = 'fk_submissions_task'
);
SET @sql := IF(@fk_task = 0,
  'ALTER TABLE submissions ADD CONSTRAINT fk_submissions_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL',
  'SELECT "fk_submissions_task already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_reviewer := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = 'agentic_ai_interns'
    AND TABLE_NAME = 'submissions'
    AND CONSTRAINT_NAME = 'fk_submissions_reviewer'
);
SET @sql := IF(@fk_reviewer = 0,
  'ALTER TABLE submissions ADD CONSTRAINT fk_submissions_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL',
  'SELECT "fk_submissions_reviewer already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Indexes (guarded so this script can be safely re-run)
SET @idx1 := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='task_assignments' AND INDEX_NAME='idx_task_assignments_user');
SET @sql := IF(@idx1 = 0, 'CREATE INDEX idx_task_assignments_user ON task_assignments(user_id)', 'SELECT "idx_task_assignments_user already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx2 := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='attendance' AND INDEX_NAME='idx_attendance_user');
SET @sql := IF(@idx2 = 0, 'CREATE INDEX idx_attendance_user ON attendance(user_id)', 'SELECT "idx_attendance_user already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx3 := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='agentic_ai_interns' AND TABLE_NAME='submissions' AND INDEX_NAME='idx_submissions_task');
SET @sql := IF(@idx3 = 0, 'CREATE INDEX idx_submissions_task ON submissions(task_id)', 'SELECT "idx_submissions_task already exists"');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
