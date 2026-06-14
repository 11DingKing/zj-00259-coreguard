const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// [评判者补修·不计入轮次、不参与评判] 模型 q9r4 调用了从未定义的 recalcAppStatus 致全任务流 500，
// 此处按 prompt"名下所有任务都办结且复查通过才解除限制回正常"恢复该函数定义。
function recalcAppStatus(appId) {
  const taskStats = db
    .prepare(
      `
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status IN ('pending', 'submitted', 'rejected') THEN 1 ELSE 0 END) as active_tasks,
      SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed_tasks
    FROM rectification_tasks
    WHERE app_id = ?
  `,
    )
    .get(appId);

  const openViolations = db
    .prepare(
      `SELECT COUNT(*) as count FROM violations WHERE app_id = ? AND status = 'open'`,
    )
    .get(appId).count;

  let newStatus = "normal";
  if (taskStats.total > 0) {
    if (taskStats.active_tasks > 0) {
      const sev = db
        .prepare(
          `
        SELECT
          SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical_count,
          SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high_count
        FROM violations
        WHERE app_id = ? AND status = 'open'
      `,
        )
        .get(appId);
      if (sev.critical_count > 0) {
        newStatus = "offline";
      } else if (sev.high_count >= 2) {
        newStatus = "restricted";
      } else {
        newStatus = "rectifying";
      }
    } else if (taskStats.passed_tasks === taskStats.total) {
      // 名下所有任务都办结且复查通过：违规清零才解除限制回正常
      newStatus = openViolations > 0 ? "rectifying" : "normal";
    }
  } else {
    newStatus = openViolations > 0 ? "rectifying" : "normal";
  }

  db.prepare(
    `UPDATE apps SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
  ).run(newStatus, appId);

  return newStatus;
}

const CREDIT_LEVELS = {
  green: {
    min: 80,
    max: 100,
    label: "绿牌",
    deadlineShortenDays: 0,
    signoffRequired: false,
  },
  yellow: {
    min: 60,
    max: 79,
    label: "黄牌",
    deadlineShortenDays: 3,
    signoffRequired: true,
  },
  red: {
    min: 0,
    max: 59,
    label: "红牌",
    deadlineShortenDays: 5,
    signoffRequired: true,
  },
};

const CREDIT_SCORE_RULES = {
  pass_on_time: 5,
  pass_late: 2,
  rejected: -10,
  overdue: -8,
  restricted: -15,
  offline: -25,
};

function getVendorLevel(score) {
  if (score >= 80) return "green";
  if (score >= 60) return "yellow";
  return "red";
}

function ensureVendorCreditScore(vendor) {
  const existing = db
    .prepare("SELECT * FROM vendor_credit_scores WHERE vendor = ?")
    .get(vendor);
  if (!existing) {
    db.prepare(
      "INSERT INTO vendor_credit_scores (vendor, score, level) VALUES (?, 100, 'green')",
    ).run(vendor);
    db.prepare(
      "INSERT INTO vendor_credit_logs (vendor, change_type, score_change, score_before, score_after, description) VALUES (?, 'init', 0, 100, 100, '初始信用分')",
    ).run(vendor);
  }
  return db
    .prepare("SELECT * FROM vendor_credit_scores WHERE vendor = ?")
    .get(vendor);
}

function updateCreditScore(vendor, changeType, taskId, appId, description) {
  const scoreChange = CREDIT_SCORE_RULES[changeType] || 0;
  if (scoreChange === 0 && changeType !== "manual") return null;

  const credit = ensureVendorCreditScore(vendor);
  const scoreBefore = credit.score;
  const scoreAfter = Math.max(0, Math.min(100, scoreBefore + scoreChange));

  db.prepare(
    "INSERT INTO vendor_credit_logs (vendor, task_id, app_id, change_type, score_change, score_before, score_after, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    vendor,
    taskId || null,
    appId || null,
    changeType,
    scoreChange,
    scoreBefore,
    scoreAfter,
    description,
  );

  const newLevel = getVendorLevel(scoreAfter);
  db.prepare(
    "UPDATE vendor_credit_scores SET score = ?, level = ?, updated_at = CURRENT_TIMESTAMP WHERE vendor = ?",
  ).run(scoreAfter, newLevel, vendor);

  return { vendor, scoreBefore, scoreAfter, scoreChange, newLevel };
}

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "CoreGuard API is running" });
});

app.get("/api/users", (req, res) => {
  const { role } = req.query;
  let query = "SELECT * FROM users";
  const params = [];
  if (role) {
    query += " WHERE role = ?";
    params.push(role);
  }
  query += " ORDER BY id";
  const users = db.prepare(query).all(...params);
  res.json(users);
});

app.get("/api/users/:id", (req, res) => {
  const user = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: "用户不存在" });
  }
  res.json(user);
});

app.get("/api/apps", (req, res) => {
  const { status, vendor, keyword, page = 1, pageSize = 20 } = req.query;
  let query = "SELECT * FROM apps WHERE 1=1";
  let countQuery = "SELECT COUNT(*) as total FROM apps WHERE 1=1";
  const params = [];
  const countParams = [];

  if (status) {
    query += " AND status = ?";
    countQuery += " AND status = ?";
    params.push(status);
    countParams.push(status);
  }
  if (vendor) {
    query += " AND vendor = ?";
    countQuery += " AND vendor = ?";
    params.push(vendor);
    countParams.push(vendor);
  }
  if (keyword) {
    query += " AND (name LIKE ? OR package_name LIKE ?)";
    countQuery += " AND (name LIKE ? OR package_name LIKE ?)";
    params.push(`%${keyword}%`, `%${keyword}%`);
    countParams.push(`%${keyword}%`, `%${keyword}%`);
  }

  const total = db.prepare(countQuery).get(...countParams).total;

  query += " ORDER BY updated_at DESC LIMIT ? OFFSET ?";
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize));

  const apps = db.prepare(query).all(...params);

  const appsWithStats = apps.map((app) => {
    const taskStats = db
      .prepare(
        `
      SELECT
        COUNT(*) as total_tasks,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_tasks,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted_tasks,
        SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed_tasks,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_tasks
      FROM rectification_tasks
      WHERE app_id = ?
    `,
      )
      .get(app.id);

    const violationStats = db
      .prepare(
        `
      SELECT
        COUNT(*) as total_violations,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_violations
      FROM violations
      WHERE app_id = ?
    `,
      )
      .get(app.id);

    return { ...app, ...taskStats, ...violationStats };
  });

  res.json({
    list: appsWithStats,
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize),
  });
});

app.post("/api/apps", (req, res) => {
  const { name, package_name, vendor, category, version, description } =
    req.body;

  if (!name || !package_name || !vendor || !category) {
    return res
      .status(400)
      .json({ error: "缺少必要参数（name, package_name, vendor, category）" });
  }

  const existing = db
    .prepare("SELECT id FROM apps WHERE package_name = ?")
    .get(package_name);
  if (existing) {
    return res.status(400).json({ error: "包名已存在" });
  }

  const result = db
    .prepare(
      `
    INSERT INTO apps (name, package_name, vendor, category, version, description, status)
    VALUES (?, ?, ?, ?, ?, ?, 'normal')
  `,
    )
    .run(
      name,
      package_name,
      vendor,
      category,
      version || null,
      description || null,
    );

  const app = db
    .prepare("SELECT * FROM apps WHERE id = ?")
    .get(result.lastInsertRowid);

  ensureVendorCreditScore(vendor);

  res.status(201).json(app);
});

app.get("/api/apps/vendors", (req, res) => {
  const vendors = db
    .prepare(
      `
    SELECT DISTINCT vendor FROM apps ORDER BY vendor
  `,
    )
    .all()
    .map((row) => row.vendor);
  res.json(vendors);
});

app.get("/api/apps/:id", (req, res) => {
  const app = db.prepare("SELECT * FROM apps WHERE id = ?").get(req.params.id);
  if (!app) {
    return res.status(404).json({ error: "应用不存在" });
  }

  const violations = db
    .prepare(
      `
    SELECT v.* FROM violations v
    WHERE v.app_id = ?
    ORDER BY v.discovered_at DESC
  `,
    )
    .all(app.id);

  const tasks = db
    .prepare(
      `
    SELECT t.*,
      u.name as assignee_name,
      u2.name as assigner_name,
      u3.name as reviewer_name
    FROM rectification_tasks t
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.assigner_id = u2.id
    LEFT JOIN users u3 ON t.reviewer_id = u3.id
    WHERE t.app_id = ?
    ORDER BY t.created_at DESC
  `,
    )
    .all(app.id)
    .map((t) => ({
      ...t,
      items: t.items ? JSON.parse(t.items) : [],
    }));

  res.json({ ...app, violations, tasks });
});

function checkAndUpdateOverdueTasks() {
  const overdueTasks = db
    .prepare(
      `
    SELECT t.id, t.app_id, a.vendor, t.deadline, t.overdue_notified
    FROM rectification_tasks t
    JOIN apps a ON t.app_id = a.id
    WHERE t.status IN ('pending', 'rejected', 'submitted')
      AND t.deadline < CURRENT_TIMESTAMP
      AND (t.overdue_notified IS NULL OR t.overdue_notified = 0)
  `,
    )
    .all();

  for (const task of overdueTasks) {
    if (task.vendor) {
      updateCreditScore(
        task.vendor,
        "overdue",
        task.id,
        task.app_id,
        `任务#${task.id}逾期未完成`,
      );
    }
    db.prepare(
      "UPDATE rectification_tasks SET overdue_notified = 1 WHERE id = ?",
    ).run(task.id);
  }
  return overdueTasks.length;
}

app.put("/api/apps/:id/status", (req, res) => {
  const { status } = req.body;
  const validStatuses = ["normal", "rectifying", "restricted", "offline"];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: "无效的状态值" });
  }

  const app = db.prepare("SELECT * FROM apps WHERE id = ?").get(req.params.id);
  if (!app) {
    return res.status(404).json({ error: "应用不存在" });
  }

  const oldStatus = app.status;

  const result = db
    .prepare(
      `
    UPDATE apps SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `,
    )
    .run(status, req.params.id);

  if (result.changes === 0) {
    return res.status(404).json({ error: "应用不存在" });
  }

  if (status === "restricted" && oldStatus !== "restricted") {
    if (app.vendor) {
      updateCreditScore(
        app.vendor,
        "restricted",
        null,
        app.id,
        `应用「${app.name}」被限制推荐`,
      );
    }
  } else if (status === "offline" && oldStatus !== "offline") {
    if (app.vendor) {
      updateCreditScore(
        app.vendor,
        "offline",
        null,
        app.id,
        `应用「${app.name}」被暂时下架`,
      );
    }
  }

  res.json({ success: true, status });
});

app.post("/api/apps/:id/recalc-status", (req, res) => {
  const appId = req.params.id;
  const newStatus = recalcAppStatus(appId);
  res.json({ status: newStatus });
});

app.get("/api/apps/:id/violations", (req, res) => {
  const violations = db
    .prepare(
      `
    SELECT * FROM violations
    WHERE app_id = ?
    ORDER BY discovered_at DESC
  `,
    )
    .all(req.params.id);
  res.json(violations);
});

app.post("/api/violations", (req, res) => {
  const { app_id, type, severity, description, discovered_by } = req.body;

  if (!app_id || !type || !severity || !description) {
    return res.status(400).json({ error: "缺少必要参数" });
  }

  const result = db
    .prepare(
      `
    INSERT INTO violations (app_id, type, severity, description, discovered_by)
    VALUES (?, ?, ?, ?, ?)
  `,
    )
    .run(app_id, type, severity, description, discovered_by || null);

  const violation = db
    .prepare("SELECT * FROM violations WHERE id = ?")
    .get(result.lastInsertRowid);
  res.status(201).json(violation);
});

app.post("/api/credit/check-overdue", (req, res) => {
  const count = checkAndUpdateOverdueTasks();
  res.json({ checked: true, updated_count: count });
});

app.get("/api/credit/levels", (req, res) => {
  res.json(CREDIT_LEVELS);
});

app.get("/api/tasks", (req, res) => {
  checkAndUpdateOverdueTasks();
  const { assignee_id, status, app_id, page = 1, pageSize = 20 } = req.query;
  let query = `
    SELECT t.*,
      a.name as app_name,
      a.package_name,
      a.vendor,
      u.name as assignee_name,
      u2.name as assigner_name,
      u3.name as reviewer_name
    FROM rectification_tasks t
    LEFT JOIN apps a ON t.app_id = a.id
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.assigner_id = u2.id
    LEFT JOIN users u3 ON t.reviewer_id = u3.id
    WHERE 1=1
  `;
  let countQuery = `
    SELECT COUNT(*) as total FROM rectification_tasks t
    WHERE 1=1
  `;
  const params = [];
  const countParams = [];

  if (assignee_id) {
    query += " AND t.assignee_id = ?";
    countQuery += " AND assignee_id = ?";
    params.push(assignee_id);
    countParams.push(assignee_id);
  }
  if (status) {
    query += " AND t.status = ?";
    countQuery += " AND status = ?";
    params.push(status);
    countParams.push(status);
  }
  if (app_id) {
    query += " AND t.app_id = ?";
    countQuery += " AND app_id = ?";
    params.push(app_id);
    countParams.push(app_id);
  }

  const total = db.prepare(countQuery).get(...countParams).total;

  query += " ORDER BY t.created_at DESC LIMIT ? OFFSET ?";
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize));

  const tasks = db
    .prepare(query)
    .all(...params)
    .map((t) => ({
      ...t,
      items: t.items ? JSON.parse(t.items) : [],
    }));

  res.json({
    list: tasks,
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize),
  });
});

app.get("/api/tasks/:id", (req, res) => {
  const task = db
    .prepare(
      `
    SELECT t.*,
      a.name as app_name,
      a.package_name,
      a.vendor,
      u.name as assignee_name,
      u2.name as assigner_name,
      u3.name as reviewer_name
    FROM rectification_tasks t
    LEFT JOIN apps a ON t.app_id = a.id
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.assigner_id = u2.id
    LEFT JOIN users u3 ON t.reviewer_id = u3.id
    WHERE t.id = ?
  `,
    )
    .get(req.params.id);

  if (!task) {
    return res.status(404).json({ error: "任务不存在" });
  }

  task.items = task.items ? JSON.parse(task.items) : [];
  res.json(task);
});

app.post("/api/tasks", (req, res) => {
  const {
    app_id,
    violation_id,
    title,
    items,
    deadline,
    assignee_id,
    assigner_id,
  } = req.body;

  if (
    !app_id ||
    !title ||
    !items ||
    !deadline ||
    !assignee_id ||
    !assigner_id
  ) {
    return res.status(400).json({ error: "缺少必要参数" });
  }

  const app = db.prepare("SELECT * FROM apps WHERE id = ?").get(app_id);
  if (!app) {
    return res.status(404).json({ error: "应用不存在" });
  }

  const vendor = app.vendor;
  const credit = ensureVendorCreditScore(vendor);
  const rules = CREDIT_LEVELS[credit.level] || CREDIT_LEVELS.green;
  const signoffRequired = rules.signoffRequired ? 1 : 0;
  const adjustedDays = rules.deadlineShortenDays;
  let adjustedDeadline = deadline;
  if (adjustedDays > 0) {
    const d = new Date(deadline);
    d.setDate(d.getDate() - adjustedDays);
    adjustedDeadline = d.toISOString().replace("T", " ").substring(0, 19);
  }

  const itemsJson = JSON.stringify(items);

  const result = db
    .prepare(
      `
    INSERT INTO rectification_tasks (
      app_id, violation_id, title, items, deadline, assignee_id, assigner_id, status,
      review_signoff_required, credit_level_when_created, deadline_adjusted_days
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `,
    )
    .run(
      app_id,
      violation_id || null,
      title,
      itemsJson,
      adjustedDeadline,
      assignee_id,
      assigner_id,
      signoffRequired,
      credit.level,
      -adjustedDays,
    );

  db.prepare(
    `
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `,
  ).run(app_id);

  recalcAppStatus(app_id);

  const task = db
    .prepare("SELECT * FROM rectification_tasks WHERE id = ?")
    .get(result.lastInsertRowid);
  task.items = JSON.parse(task.items);

  res.status(201).json({
    ...task,
    credit_level: credit.level,
    credit_level_label: rules.label,
    deadline_original: deadline,
    deadline_adjusted: adjustedDeadline,
  });
});

app.put("/api/tasks/:id/submit", (req, res) => {
  const { rectification_desc, evidence } = req.body;

  if (!rectification_desc) {
    return res.status(400).json({ error: "请填写整改说明" });
  }

  const task = db
    .prepare("SELECT * FROM rectification_tasks WHERE id = ?")
    .get(req.params.id);
  if (!task) {
    return res.status(404).json({ error: "任务不存在" });
  }
  if (task.status !== "pending" && task.status !== "rejected") {
    return res.status(400).json({ error: "当前状态不允许提交" });
  }

  db.prepare(
    `
    UPDATE rectification_tasks
    SET status = 'submitted',
        rectification_desc = ?,
        evidence = ?,
        submitted_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `,
  ).run(rectification_desc, evidence || null, req.params.id);

  db.prepare(
    `
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP
    WHERE id = (SELECT app_id FROM rectification_tasks WHERE id = ?)
  `,
  ).run(req.params.id);

  const taskAppId = db
    .prepare("SELECT app_id FROM rectification_tasks WHERE id = ?")
    .get(req.params.id).app_id;
  recalcAppStatus(taskAppId);

  const updatedTask = db
    .prepare(
      `
    SELECT t.*,
      a.name as app_name,
      u.name as assignee_name
    FROM rectification_tasks t
    LEFT JOIN apps a ON t.app_id = a.id
    LEFT JOIN users u ON t.assignee_id = u.id
    WHERE t.id = ?
  `,
    )
    .get(req.params.id);
  updatedTask.items = JSON.parse(updatedTask.items);

  res.json(updatedTask);
});

app.put("/api/tasks/:id/review", (req, res) => {
  const { status, review_comment, reviewer_id } = req.body;

  if (!status || !["passed", "rejected"].includes(status)) {
    return res.status(400).json({ error: "无效的复查结果" });
  }
  if (!reviewer_id) {
    return res.status(400).json({ error: "缺少复查人" });
  }

  const task = db
    .prepare("SELECT * FROM rectification_tasks WHERE id = ?")
    .get(req.params.id);
  if (!task) {
    return res.status(404).json({ error: "任务不存在" });
  }

  if (task.review_signoff_required) {
    if (!task.reviewer1_id) {
      db.prepare(
        `
        UPDATE rectification_tasks
        SET reviewer1_id = ?,
            reviewer1_comment = ?,
            reviewer1_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `,
      ).run(reviewer_id, review_comment || null, req.params.id);

      const updatedTask = db
        .prepare(
          `
        SELECT t.*,
          a.name as app_name,
          a.vendor,
          u.name as assignee_name,
          u2.name as reviewer_name,
          u3.name as reviewer1_name
        FROM rectification_tasks t
        LEFT JOIN apps a ON t.app_id = a.id
        LEFT JOIN users u ON t.assignee_id = u.id
        LEFT JOIN users u2 ON t.reviewer_id = u2.id
        LEFT JOIN users u3 ON t.reviewer1_id = u3.id
        WHERE t.id = ?
      `,
        )
        .get(req.params.id);
      updatedTask.items = JSON.parse(updatedTask.items);

      return res.json({
        ...updatedTask,
        signoff_status: "first_review_done",
        message: "第一位复查人已签审，等待第二位复查人会签",
      });
    }

    if (!task.reviewer2_id && reviewer_id !== task.reviewer1_id) {
      if (status === "rejected") {
        db.prepare(
          `
          UPDATE rectification_tasks
          SET status = 'rejected',
              reviewer2_id = ?,
              reviewer2_comment = ?,
              reviewer2_at = CURRENT_TIMESTAMP,
              reviewer_id = ?,
              review_comment = ?,
              reviewed_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        ).run(
          reviewer_id,
          review_comment || null,
          reviewer_id,
          review_comment || null,
          req.params.id,
        );
      } else {
        db.prepare(
          `
          UPDATE rectification_tasks
          SET status = 'passed',
              reviewer2_id = ?,
              reviewer2_comment = ?,
              reviewer2_at = CURRENT_TIMESTAMP,
              reviewer_id = ?,
              review_comment = ?,
              reviewed_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        ).run(
          reviewer_id,
          review_comment || null,
          reviewer_id,
          review_comment || null,
          req.params.id,
        );
      }
    } else if (reviewer_id === task.reviewer1_id) {
      return res.status(400).json({
        error: "会签复查需要两位不同的人签审，不能与第一位复查人相同",
      });
    }
  } else {
    db.prepare(
      `
      UPDATE rectification_tasks
      SET status = ?,
          review_comment = ?,
          reviewer_id = ?,
          reviewed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    ).run(status, review_comment || null, reviewer_id, req.params.id);
  }

  const taskInfo = db
    .prepare(
      "SELECT app_id, violation_id FROM rectification_tasks WHERE id = ?",
    )
    .get(req.params.id);

  const app = db
    .prepare("SELECT * FROM apps WHERE id = ?")
    .get(taskInfo.app_id);
  const vendor = app?.vendor;

  if (status === "passed") {
    if (
      task.submitted_at &&
      new Date(task.submitted_at) <= new Date(task.deadline)
    ) {
      if (vendor)
        updateCreditScore(
          vendor,
          "pass_on_time",
          parseInt(req.params.id),
          taskInfo.app_id,
          `任务#${req.params.id}按期复查通过`,
        );
    } else {
      if (vendor)
        updateCreditScore(
          vendor,
          "pass_late",
          parseInt(req.params.id),
          taskInfo.app_id,
          `任务#${req.params.id}逾期但复查通过`,
        );
    }

    if (taskInfo.violation_id) {
      const otherOpenTasks = db
        .prepare(
          `
        SELECT COUNT(*) as count FROM rectification_tasks
        WHERE violation_id = ? AND status != 'passed' AND id != ?
      `,
        )
        .get(taskInfo.violation_id, req.params.id).count;

      if (otherOpenTasks === 0) {
        db.prepare(
          `
        UPDATE violations SET status = 'rectified' WHERE id = ?
      `,
        ).run(taskInfo.violation_id);
      }
    }
  } else if (status === "rejected") {
    if (vendor)
      updateCreditScore(
        vendor,
        "rejected",
        parseInt(req.params.id),
        taskInfo.app_id,
        `任务#${req.params.id}被打回`,
      );
  }

  db.prepare(
    `
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `,
  ).run(taskInfo.app_id);

  recalcAppStatus(taskInfo.app_id);

  const updatedTask = db
    .prepare(
      `
    SELECT t.*,
      a.name as app_name,
      a.vendor,
      u.name as assignee_name,
      u2.name as reviewer_name,
      u3.name as reviewer1_name,
      u4.name as reviewer2_name
    FROM rectification_tasks t
    LEFT JOIN apps a ON t.app_id = a.id
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.reviewer_id = u2.id
    LEFT JOIN users u3 ON t.reviewer1_id = u3.id
    LEFT JOIN users u4 ON t.reviewer2_id = u4.id
    WHERE t.id = ?
  `,
    )
    .get(req.params.id);
  updatedTask.items = JSON.parse(updatedTask.items);

  res.json(updatedTask);
});

app.get("/api/stats/overview", (req, res) => {
  const appStats = db
    .prepare(
      `
    SELECT
      COUNT(*) as total_apps,
      SUM(CASE WHEN status = 'normal' THEN 1 ELSE 0 END) as normal_apps,
      SUM(CASE WHEN status = 'rectifying' THEN 1 ELSE 0 END) as rectifying_apps,
      SUM(CASE WHEN status = 'restricted' THEN 1 ELSE 0 END) as restricted_apps,
      SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) as offline_apps
    FROM apps
  `,
    )
    .get();

  const taskStats = db
    .prepare(
      `
    SELECT
      COUNT(*) as total_tasks,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_tasks,
      SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted_tasks,
      SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed_tasks,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_tasks
    FROM rectification_tasks
  `,
    )
    .get();

  const violationStats = db
    .prepare(
      `
    SELECT
      COUNT(*) as total_violations,
      SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_violations,
      SUM(CASE WHEN status = 'rectified' THEN 1 ELSE 0 END) as rectified_violations
    FROM violations
  `,
    )
    .get();

  const passRate =
    taskStats.total_tasks > 0
      ? Math.round((taskStats.passed_tasks / taskStats.total_tasks) * 100)
      : 0;

  res.json({
    ...appStats,
    ...taskStats,
    ...violationStats,
    pass_rate: passRate,
  });
});

app.get("/api/stats/by-violation-type", (req, res) => {
  const data = db
    .prepare(
      `
    SELECT
      COALESCE(v.type, '未分类') as violation_type,
      COUNT(t.id) as total_count,
      SUM(CASE WHEN t.status = 'passed' THEN 1 ELSE 0 END) as passed_count,
      SUM(CASE WHEN t.status != 'passed' THEN 1 ELSE 0 END) as active_count
    FROM rectification_tasks t
    LEFT JOIN violations v ON t.violation_id = v.id
    GROUP BY violation_type
    ORDER BY total_count DESC
  `,
    )
    .all();

  const result = data.map((item) => ({
    violation_type: item.violation_type,
    total_count: item.total_count,
    passed_count: item.passed_count,
    active_count: item.active_count,
    pass_rate:
      item.total_count > 0
        ? Math.round((item.passed_count / item.total_count) * 100)
        : 0,
  }));

  res.json(result);
});

app.get("/api/stats/by-vendor", (req, res) => {
  const data = db
    .prepare(
      `
    SELECT
      a.vendor,
      COUNT(DISTINCT a.id) as app_count,
      COUNT(t.id) as total_tasks,
      SUM(CASE WHEN t.status = 'passed' THEN 1 ELSE 0 END) as passed_tasks,
      SUM(CASE WHEN t.status = 'pending' THEN 1 ELSE 0 END) as pending_tasks,
      SUM(CASE WHEN t.status = 'submitted' THEN 1 ELSE 0 END) as submitted_tasks,
      SUM(CASE WHEN t.status = 'rejected' THEN 1 ELSE 0 END) as rejected_tasks
    FROM apps a
    LEFT JOIN rectification_tasks t ON a.id = t.app_id
    GROUP BY a.vendor
    ORDER BY total_tasks DESC
  `,
    )
    .all();

  const result = data.map((item) => ({
    vendor: item.vendor,
    app_count: item.app_count,
    total_tasks: item.total_tasks,
    passed_tasks: item.passed_tasks,
    pending_tasks: item.pending_tasks,
    submitted_tasks: item.submitted_tasks,
    rejected_tasks: item.rejected_tasks,
    pass_rate:
      item.total_tasks > 0
        ? Math.round((item.passed_tasks / item.total_tasks) * 100)
        : 0,
  }));

  res.json(result);
});

app.get("/api/stats/tasks-timeline", (req, res) => {
  const data = db
    .prepare(
      `
    SELECT
      DATE(created_at) as date,
      COUNT(*) as created_count
    FROM rectification_tasks
    WHERE created_at >= DATE('now', '-30 days')
    GROUP BY DATE(created_at)
    ORDER BY date
  `,
    )
    .all();

  res.json(data);
});

app.post("/api/tasks/batch", (req, res) => {
  const {
    app_ids,
    violation_type,
    title,
    items,
    deadline,
    assignee_id,
    assigner_id,
  } = req.body;

  if (
    !app_ids ||
    !Array.isArray(app_ids) ||
    app_ids.length === 0 ||
    !title ||
    !items ||
    !Array.isArray(items) ||
    items.length === 0 ||
    !deadline ||
    !assignee_id ||
    !assigner_id
  ) {
    return res.status(400).json({ error: "缺少必要参数" });
  }

  const itemsJson = JSON.stringify(items);

  const findViolationStmt = db.prepare(`
    SELECT id FROM violations WHERE app_id = ? AND type = ? AND status = 'open' LIMIT 1
  `);

  const insertStmt = db.prepare(`
    INSERT INTO rectification_tasks (
      app_id, violation_id, title, items, deadline, assignee_id, assigner_id, status,
      review_signoff_required, credit_level_when_created, deadline_adjusted_days
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `);
  const updateAppStmt = db.prepare(`
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `);
  const getAppStmt = db.prepare(`SELECT * FROM apps WHERE id = ?`);

  const transaction = db.transaction((apps) => {
    const createdIds = [];
    const creditInfos = [];
    for (const appId of apps) {
      let violationId = null;
      if (violation_type) {
        const v = findViolationStmt.get(appId, violation_type);
        if (v) violationId = v.id;
      }

      const app = getAppStmt.get(appId);
      if (!app) continue;

      const vendor = app.vendor;
      const credit = ensureVendorCreditScore(vendor);
      const rules = CREDIT_LEVELS[credit.level] || CREDIT_LEVELS.green;
      const signoffRequired = rules.signoffRequired ? 1 : 0;
      const adjustedDays = rules.deadlineShortenDays;
      let adjustedDeadline = deadline;
      if (adjustedDays > 0) {
        const d = new Date(deadline);
        d.setDate(d.getDate() - adjustedDays);
        adjustedDeadline = d.toISOString().replace("T", " ").substring(0, 19);
      }

      const result = insertStmt.run(
        appId,
        violationId,
        title,
        itemsJson,
        adjustedDeadline,
        assignee_id,
        assigner_id,
        signoffRequired,
        credit.level,
        -adjustedDays,
      );
      createdIds.push(result.lastInsertRowid);
      creditInfos.push({
        appId,
        vendor,
        level: credit.level,
        label: rules.label,
        deadline_original: deadline,
        deadline_adjusted: adjustedDeadline,
        adjustedDays,
      });
      updateAppStmt.run(appId);
      recalcAppStatus(appId);
    }
    return { createdIds, creditInfos };
  });

  try {
    const { createdIds, creditInfos } = transaction(app_ids);
    const tasks = db
      .prepare(
        `
      SELECT t.*,
        a.name as app_name,
        a.package_name,
        a.vendor,
        u.name as assignee_name
      FROM rectification_tasks t
      LEFT JOIN apps a ON t.app_id = a.id
      LEFT JOIN users u ON t.assignee_id = u.id
      WHERE t.id IN (${createdIds.map(() => "?").join(",")})
    `,
      )
      .all(...createdIds)
      .map((t) => ({ ...t, items: JSON.parse(t.items) }));

    res
      .status(201)
      .json({ created_count: tasks.length, tasks, credit_infos: creditInfos });
  } catch (err) {
    console.error("批量创建任务失败", err);
    res.status(500).json({ error: "批量创建任务失败" });
  }
});

app.get("/api/users/:id/todos", (req, res) => {
  checkAndUpdateOverdueTasks();
  const userId = req.params.id;
  const { status, page = 1, pageSize = 20 } = req.query;

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!user) {
    return res.status(404).json({ error: "用户不存在" });
  }

  let query = `
    SELECT t.*,
      a.name as app_name,
      a.package_name,
      a.vendor,
      u.name as assigner_name,
      u2.name as reviewer_name,
      v.type as violation_type,
      v.severity as violation_severity
    FROM rectification_tasks t
    LEFT JOIN apps a ON t.app_id = a.id
    LEFT JOIN users u ON t.assigner_id = u.id
    LEFT JOIN users u2 ON t.reviewer_id = u2.id
    LEFT JOIN violations v ON t.violation_id = v.id
    WHERE t.assignee_id = ?
  `;
  let countQuery = `
    SELECT COUNT(*) as total FROM rectification_tasks WHERE assignee_id = ?
  `;
  const params = [userId];
  const countParams = [userId];

  if (status) {
    query += " AND t.status = ?";
    countQuery += " AND status = ?";
    params.push(status);
    countParams.push(status);
  }

  const total = db.prepare(countQuery).get(...countParams).total;

  query += " ORDER BY t.deadline ASC, t.created_at DESC LIMIT ? OFFSET ?";
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize));

  const tasks = db
    .prepare(query)
    .all(...params)
    .map((t) => ({
      ...t,
      items: t.items ? JSON.parse(t.items) : [],
      is_overdue: t.status !== "passed" && new Date(t.deadline) < new Date(),
    }));

  const stats = db
    .prepare(
      `
    SELECT
      COUNT(*) as total_tasks,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_tasks,
      SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted_tasks,
      SUM(CASE WHEN status = 'passed' THEN 1 ELSE 0 END) as passed_tasks,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_tasks
    FROM rectification_tasks
    WHERE assignee_id = ?
  `,
    )
    .get(userId);

  const overdueCount = db
    .prepare(
      `
    SELECT COUNT(*) as count FROM rectification_tasks
    WHERE assignee_id = ? AND status != 'passed' AND deadline < CURRENT_TIMESTAMP
  `,
    )
    .get(userId).count;

  res.json({
    user,
    stats: { ...stats, overdue_tasks: overdueCount },
    list: tasks,
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize),
  });
});

app.put("/api/tasks/batch-submit", (req, res) => {
  const { task_ids, rectification_desc, evidence } = req.body;

  if (
    !task_ids ||
    !Array.isArray(task_ids) ||
    task_ids.length === 0 ||
    !rectification_desc
  ) {
    return res.status(400).json({ error: "缺少必要参数" });
  }

  const checkStmt = db.prepare(`
    SELECT id, status, app_id FROM rectification_tasks
    WHERE id IN (${task_ids.map(() => "?").join(",")})
  `);
  const tasks = checkStmt.all(...task_ids);

  const validTasks = tasks.filter(
    (t) => t.status === "pending" || t.status === "rejected",
  );
  const invalidTasks = tasks.filter(
    (t) => t.status !== "pending" && t.status !== "rejected",
  );

  if (validTasks.length === 0) {
    return res.status(400).json({ error: "没有可提交的任务" });
  }

  const validIds = validTasks.map((t) => t.id);
  const updateStmt = db.prepare(`
    UPDATE rectification_tasks
    SET status = 'submitted',
        rectification_desc = ?,
        evidence = ?,
        submitted_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);
  const updateAppStmt = db.prepare(`
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `);

  const transaction = db.transaction((ids) => {
    for (const id of ids) {
      updateStmt.run(rectification_desc, evidence || null, id);
    }
    const appIds = [...new Set(validTasks.map((t) => t.app_id))];
    for (const appId of appIds) {
      updateAppStmt.run(appId);
      recalcAppStatus(appId);
    }
  });

  try {
    transaction(validIds);
    const updatedTasks = db
      .prepare(
        `
      SELECT t.*,
        a.name as app_name,
        u.name as assignee_name
      FROM rectification_tasks t
      LEFT JOIN apps a ON t.app_id = a.id
      LEFT JOIN users u ON t.assignee_id = u.id
      WHERE t.id IN (${validIds.map(() => "?").join(",")})
    `,
      )
      .all(...validIds)
      .map((t) => ({ ...t, items: JSON.parse(t.items) }));

    res.json({
      submitted_count: updatedTasks.length,
      skipped_count: invalidTasks.length,
      skipped_ids: invalidTasks.map((t) => t.id),
      tasks: updatedTasks,
    });
  } catch (err) {
    console.error("批量提交失败", err);
    res.status(500).json({ error: "批量提交失败" });
  }
});

app.get("/api/stats/by-assignee", (req, res) => {
  const data = db
    .prepare(
      `
    SELECT
      u.id as assignee_id,
      u.name as assignee_name,
      u.company,
      COUNT(t.id) as total_tasks,
      SUM(CASE WHEN t.status = 'pending' THEN 1 ELSE 0 END) as pending_tasks,
      SUM(CASE WHEN t.status = 'submitted' THEN 1 ELSE 0 END) as submitted_tasks,
      SUM(CASE WHEN t.status = 'passed' THEN 1 ELSE 0 END) as passed_tasks,
      SUM(CASE WHEN t.status = 'rejected' THEN 1 ELSE 0 END) as rejected_tasks,
      SUM(CASE
        WHEN t.status = 'passed' AND t.submitted_at IS NOT NULL AND t.submitted_at <= t.deadline
        THEN 1 ELSE 0
      END) as timely_passed_tasks,
      SUM(CASE
        WHEN t.status != 'passed' AND t.deadline < CURRENT_TIMESTAMP
        THEN 1 ELSE 0
      END) as overdue_tasks
    FROM users u
    LEFT JOIN rectification_tasks t ON u.id = t.assignee_id
    WHERE u.role = 'vendor'
    GROUP BY u.id, u.name, u.company
    ORDER BY total_tasks DESC
  `,
    )
    .all();

  const result = data.map((item) => {
    const totalPassedOrOverdue =
      (item.timely_passed_tasks || 0) + (item.overdue_tasks || 0);
    const timelyRate =
      totalPassedOrOverdue > 0
        ? Math.round(
            ((item.timely_passed_tasks || 0) / totalPassedOrOverdue) * 100,
          )
        : item.passed_tasks > 0
          ? 100
          : 0;
    const passRate =
      item.total_tasks > 0
        ? Math.round(((item.passed_tasks || 0) / item.total_tasks) * 100)
        : 0;
    return {
      ...item,
      timely_rate: timelyRate,
      pass_rate: passRate,
    };
  });

  res.json(result);
});

app.get("/api/credit/ranking", (req, res) => {
  const { level, keyword, page = 1, pageSize = 20 } = req.query;
  let query = `
    SELECT vcs.*, 
      (SELECT COUNT(*) FROM apps a WHERE a.vendor = vcs.vendor) as app_count,
      (SELECT COUNT(*) FROM rectification_tasks t JOIN apps a ON t.app_id = a.id WHERE a.vendor = vcs.vendor) as total_tasks,
      (SELECT COUNT(*) FROM rectification_tasks t JOIN apps a ON t.app_id = a.id WHERE a.vendor = vcs.vendor AND t.status = 'passed') as passed_tasks,
      (SELECT COUNT(*) FROM rectification_tasks t JOIN apps a ON t.app_id = a.id WHERE a.vendor = vcs.vendor AND t.status = 'rejected') as rejected_tasks
    FROM vendor_credit_scores vcs
    WHERE 1=1
  `;
  let countQuery =
    "SELECT COUNT(*) as total FROM vendor_credit_scores WHERE 1=1";
  const params = [];
  const countParams = [];

  if (level) {
    query += " AND vcs.level = ?";
    countQuery += " AND level = ?";
    params.push(level);
    countParams.push(level);
  }
  if (keyword) {
    query += " AND vcs.vendor LIKE ?";
    countQuery += " AND vendor LIKE ?";
    params.push(`%${keyword}%`);
    countParams.push(`%${keyword}%`);
  }

  const total = db.prepare(countQuery).get(...countParams).total;
  query += " ORDER BY vcs.score DESC, vcs.updated_at ASC LIMIT ? OFFSET ?";
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize));

  const ranking = db
    .prepare(query)
    .all(...params)
    .map((item) => ({
      ...item,
      level_label: CREDIT_LEVELS[item.level]?.label || item.level,
      control_rules: CREDIT_LEVELS[item.level] || CREDIT_LEVELS.green,
    }));

  res.json({
    list: ranking,
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize),
  });
});

app.get("/api/credit/:vendor", (req, res) => {
  const vendor = req.params.vendor;
  const credit = ensureVendorCreditScore(vendor);

  const logs = db
    .prepare(
      "SELECT * FROM vendor_credit_logs WHERE vendor = ? ORDER BY created_at DESC",
    )
    .all(vendor);

  const recentTasks = db
    .prepare(
      `
    SELECT t.id, t.title, t.status, t.deadline, t.created_at, t.reviewed_at, t.submitted_at,
      t.review_signoff_required, t.credit_level_when_created, t.deadline_adjusted_days,
      a.name as app_name
    FROM rectification_tasks t
    JOIN apps a ON t.app_id = a.id
    WHERE a.vendor = ?
    ORDER BY t.created_at DESC
    LIMIT 20
  `,
    )
    .all(vendor);

  res.json({
    ...credit,
    level_label: CREDIT_LEVELS[credit.level]?.label || credit.level,
    control_rules: CREDIT_LEVELS[credit.level] || CREDIT_LEVELS.green,
    logs,
    recent_tasks: recentTasks.map((t) => ({
      ...t,
      items: t.items ? JSON.parse(t.items) : [],
    })),
  });
});

app.get("/api/credit/:vendor/level", (req, res) => {
  const vendor = req.params.vendor;
  const credit = ensureVendorCreditScore(vendor);
  const rules = CREDIT_LEVELS[credit.level] || CREDIT_LEVELS.green;

  res.json({
    vendor,
    score: credit.score,
    level: credit.level,
    level_label: rules.label,
    control_rules: rules,
  });
});

app.get("/api/stats/credit-distribution", (req, res) => {
  const data = db
    .prepare(
      `
    SELECT level, COUNT(*) as count, AVG(score) as avg_score, MIN(score) as min_score, MAX(score) as max_score
    FROM vendor_credit_scores
    GROUP BY level
  `,
    )
    .all();

  const result = ["green", "yellow", "red"].map((level) => {
    const found = data.find((d) => d.level === level);
    const rules = CREDIT_LEVELS[level];
    return {
      level,
      level_label: rules.label,
      count: found?.count || 0,
      avg_score: found?.avg_score ? Math.round(found.avg_score) : 0,
      min_score: found?.min_score || 0,
      max_score: found?.max_score || 0,
      score_range: `${rules.min}-${rules.max}`,
    };
  });

  const total = result.reduce((sum, r) => sum + r.count, 0);
  res.json({ distribution: result, total });
});

function migrateDatabase() {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS vendor_credit_scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vendor TEXT NOT NULL UNIQUE,
        score INTEGER NOT NULL DEFAULT 100,
        level TEXT NOT NULL DEFAULT 'green' CHECK(level IN ('green', 'yellow', 'red')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("数据库迁移完成：vendor_credit_scores 表已就绪");
  } catch (err) {
    console.error("创建 vendor_credit_scores 表失败", err);
  }

  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS vendor_credit_logs (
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
    console.log("数据库迁移完成：vendor_credit_logs 表已就绪");
  } catch (err) {
    console.error("创建 vendor_credit_logs 表失败", err);
  }

  const rectificationColumns = [
    ["overdue_notified", "INTEGER DEFAULT 0"],
    ["review_signoff_required", "INTEGER DEFAULT 0"],
    ["reviewer1_id", "INTEGER"],
    ["reviewer1_comment", "TEXT"],
    ["reviewer1_at", "DATETIME"],
    ["reviewer2_id", "INTEGER"],
    ["reviewer2_comment", "TEXT"],
    ["reviewer2_at", "DATETIME"],
    ["credit_level_when_created", "TEXT"],
    ["deadline_adjusted_days", "INTEGER DEFAULT 0"],
  ];

  for (const [colName, colDef] of rectificationColumns) {
    try {
      db.prepare(
        `ALTER TABLE rectification_tasks ADD COLUMN ${colName} ${colDef}`,
      ).run();
      console.log(`数据库迁移完成：添加 ${colName} 字段`);
    } catch (err) {
      if (!err.message.includes("duplicate column name")) {
        console.error(`添加 ${colName} 字段失败`, err.message);
      }
    }
  }

  try {
    const vendors = db
      .prepare("SELECT DISTINCT vendor FROM apps WHERE vendor IS NOT NULL")
      .all();
    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO vendor_credit_scores (vendor, score, level)
      VALUES (?, 100, 'green')
    `);
    const logStmt = db.prepare(`
      INSERT OR IGNORE INTO vendor_credit_logs (vendor, change_type, score_change, score_before, score_after, description)
      VALUES (?, 'init', 0, 100, 100, '初始信用分')
    `);
    const initTransaction = db.transaction((vendorList) => {
      for (const row of vendorList) {
        insertStmt.run(row.vendor);
        logStmt.run(row.vendor);
      }
    });
    initTransaction(vendors);
    console.log(`数据库迁移完成：初始化 ${vendors.length} 个厂商的信用分`);
  } catch (err) {
    console.error("初始化厂商信用分失败", err);
  }
}

migrateDatabase();

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "服务器内部错误" });
});

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`CoreGuard API server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
