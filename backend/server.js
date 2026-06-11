const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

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

app.put("/api/apps/:id/status", (req, res) => {
  const { status } = req.body;
  const validStatuses = ["normal", "rectifying", "restricted", "offline"];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: "无效的状态值" });
  }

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

  res.json({ success: true, status });
});

app.post("/api/apps/:id/recalc-status", (req, res) => {
  const appId = req.params.id;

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

  let newStatus = "normal";
  if (taskStats.total > 0) {
    if (taskStats.active_tasks > 0) {
      const violationStats = db
        .prepare(
          `
        SELECT
          SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical_count,
          SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high_count
        FROM violations v
        WHERE v.app_id = ? AND v.status = 'open'
      `,
        )
        .get(appId);

      if (violationStats.critical_count > 0) {
        newStatus = "offline";
      } else if (violationStats.high_count >= 2) {
        newStatus = "restricted";
      } else {
        newStatus = "rectifying";
      }
    } else if (taskStats.passed_tasks > 0) {
      const openViolations = db
        .prepare(
          `
        SELECT COUNT(*) as count FROM violations
        WHERE app_id = ? AND status = 'open'
      `,
        )
        .get(appId).count;
      newStatus = openViolations > 0 ? "rectifying" : "normal";
    }
  }

  db.prepare(
    `
    UPDATE apps SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `,
  ).run(newStatus, appId);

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

app.get("/api/tasks", (req, res) => {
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

  const itemsJson = JSON.stringify(items);

  const result = db
    .prepare(
      `
    INSERT INTO rectification_tasks (
      app_id, violation_id, title, items, deadline, assignee_id, assigner_id, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
  `,
    )
    .run(
      app_id,
      violation_id || null,
      title,
      itemsJson,
      deadline,
      assignee_id,
      assigner_id,
    );

  db.prepare(
    `
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `,
  ).run(app_id);

  const task = db
    .prepare("SELECT * FROM rectification_tasks WHERE id = ?")
    .get(result.lastInsertRowid);
  task.items = JSON.parse(task.items);

  res.status(201).json(task);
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
  if (task.status !== "submitted") {
    return res.status(400).json({ error: "当前状态不允许复查" });
  }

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

  const taskInfo = db
    .prepare(
      "SELECT app_id, violation_id FROM rectification_tasks WHERE id = ?",
    )
    .get(req.params.id);

  if (status === "passed" && taskInfo.violation_id) {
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

  db.prepare(
    `
    UPDATE apps SET updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `,
  ).run(taskInfo.app_id);

  const updatedTask = db
    .prepare(
      `
    SELECT t.*,
      a.name as app_name,
      u.name as assignee_name,
      u2.name as reviewer_name
    FROM rectification_tasks t
    LEFT JOIN apps a ON t.app_id = a.id
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.reviewer_id = u2.id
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
      v.type as violation_type,
      COUNT(*) as total_count,
      SUM(CASE WHEN t.status = 'passed' THEN 1 ELSE 0 END) as passed_count,
      SUM(CASE WHEN t.status != 'passed' THEN 1 ELSE 0 END) as active_count
    FROM violations v
    LEFT JOIN rectification_tasks t ON v.id = t.violation_id
    GROUP BY v.type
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

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "服务器内部错误" });
});

app.listen(PORT, () => {
  console.log(`CoreGuard API server running on http://localhost:${PORT}`);
});
