const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

function getTestDbPath() {
  return path.join(__dirname, "data", "test.db");
}

function initTestDb() {
  const dbPath = getTestDbPath();
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('governance', 'vendor')),
      company TEXT,
      phone TEXT,
      email TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE apps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      package_name TEXT NOT NULL UNIQUE,
      vendor TEXT NOT NULL,
      category TEXT NOT NULL,
      icon TEXT,
      status TEXT NOT NULL DEFAULT 'normal' CHECK(status IN ('normal', 'rectifying', 'restricted', 'offline')),
      description TEXT,
      version TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE violations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      app_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      description TEXT NOT NULL,
      discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      discovered_by INTEGER,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'rectified', 'closed')),
      FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
    );

    CREATE TABLE rectification_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      app_id INTEGER NOT NULL,
      violation_id INTEGER,
      title TEXT NOT NULL,
      items TEXT NOT NULL,
      deadline DATETIME NOT NULL,
      assignee_id INTEGER NOT NULL,
      assigner_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'submitted', 'passed', 'rejected')),
      rectification_desc TEXT,
      evidence TEXT,
      submitted_at DATETIME,
      reviewer_id INTEGER,
      review_comment TEXT,
      reviewed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      review_signoff_required INTEGER DEFAULT 0,
      reviewer1_id INTEGER,
      reviewer1_comment TEXT,
      reviewer1_at DATETIME,
      reviewer2_id INTEGER,
      reviewer2_comment TEXT,
      reviewer2_at DATETIME,
      credit_level_when_created TEXT,
      deadline_adjusted_days INTEGER DEFAULT 0,
      overdue_notified INTEGER DEFAULT 0,
      FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
    );

    CREATE TABLE vendor_credit_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor TEXT NOT NULL UNIQUE,
      score INTEGER NOT NULL DEFAULT 100,
      level TEXT NOT NULL DEFAULT 'green' CHECK(level IN ('green', 'yellow', 'red')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE vendor_credit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor TEXT NOT NULL,
      task_id INTEGER,
      app_id INTEGER,
      change_type TEXT NOT NULL CHECK(change_type IN ('init', 'pass_on_time', 'pass_late', 'rejected', 'overdue', 'restricted', 'offline', 'manual')),
      score_change INTEGER NOT NULL,
      score_before INTEGER NOT NULL,
      score_after INTEGER NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const users = [
    { id: 1, name: "张治理", role: "governance", company: "监管平台", phone: "13800000001", email: "zhang@govern.gov" },
    { id: 2, name: "李监管", role: "governance", company: "监管平台", phone: "13800000002", email: "li@govern.gov" },
    { id: 3, name: "王对接", role: "vendor", company: "星辰科技", phone: "13900000001", email: "wang@startech.com" },
    { id: 4, name: "赵经理", role: "vendor", company: "云翔网络", phone: "13900000002", email: "zhao@yunxiang.com" },
  ];
  for (const u of users) {
    db.prepare("INSERT INTO users (id, name, role, company, phone, email) VALUES (?, ?, ?, ?, ?, ?)").run(
      u.id, u.name, u.role, u.company, u.phone, u.email
    );
  }

  const insertVendorCredit = db.prepare(
    "INSERT OR IGNORE INTO vendor_credit_scores (vendor, score, level) VALUES (?, ?, ?)"
  );
  const insertCreditLog = db.prepare(
    "INSERT OR IGNORE INTO vendor_credit_logs (vendor, change_type, score_change, score_before, score_after, description) VALUES (?, ?, ?, ?, ?, ?)"
  );
  for (const vendor of ["星辰科技", "云翔网络"]) {
    insertVendorCredit.run(vendor, 100, "green");
    insertCreditLog.run(vendor, "init", 0, 100, 100, "初始信用分");
  }

  return db;
}

function cleanupTestDb() {
  const dbPath = getTestDbPath();
  try {
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    if (fs.existsSync(dbPath + "-shm")) fs.unlinkSync(dbPath + "-shm");
    if (fs.existsSync(dbPath + "-wal")) fs.unlinkSync(dbPath + "-wal");
  } catch (e) {}
}

function futureDaysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().replace("T", " ").substring(0, 19);
}

module.exports = {
  getTestDbPath,
  initTestDb,
  cleanupTestDb,
  futureDaysFromNow,
};
