-- ============================================================
-- AgenticAI Interns Portal — Database Schema (full, v2)
-- Run this in MySQL Workbench (or `mysql -u root -p < db/schema.sql`)
-- for a brand-new setup. If you already have a database from
-- before tasks/attendance/reviews existed, use db/migrate_v2.sql
-- instead — it upgrades your existing data in place.
-- ============================================================

CREATE DATABASE IF NOT EXISTS agentic_ai_interns
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE agentic_ai_interns;

CREATE TABLE IF NOT EXISTS users (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(100)  NOT NULL,
  email          VARCHAR(150)  NOT NULL UNIQUE,
  password_hash  VARCHAR(255)  NOT NULL,
  role           ENUM('applicant', 'admin') NOT NULL DEFAULT 'applicant',
  track          VARCHAR(100)  DEFAULT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tasks (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  title        VARCHAR(200) NOT NULL,
  description  TEXT,
  due_date     DATE DEFAULT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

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

CREATE TABLE IF NOT EXISTS submissions (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL,
  task_id           INT DEFAULT NULL,
  original_filename VARCHAR(255) NOT NULL,
  stored_filename   VARCHAR(255) NOT NULL,
  file_size         INT,
  note              TEXT,
  admin_comment     TEXT DEFAULT NULL,
  rating            TINYINT DEFAULT NULL,
  reviewed_at       TIMESTAMP NULL DEFAULT NULL,
  reviewed_by       INT DEFAULT NULL,
  submitted_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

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

CREATE INDEX idx_submissions_user ON submissions(user_id);
CREATE INDEX idx_submissions_task ON submissions(task_id);
CREATE INDEX idx_task_assignments_user ON task_assignments(user_id);
CREATE INDEX idx_attendance_user ON attendance(user_id);
