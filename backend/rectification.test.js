process.env.NODE_ENV = "test";
process.env.DB_NAME = "test.db";

const { initTestDb, cleanupTestDb, futureDaysFromNow } = require("./test-helper");

let request;
let db;
let app;

beforeAll(() => {
  cleanupTestDb();
  db = initTestDb();
  delete require.cache[require.resolve("./db")];
  delete require.cache[require.resolve("./server")];
  const supertest = require("supertest");
  app = require("./server");
  request = supertest(app);
});

afterAll(() => {
  cleanupTestDb();
});

function getApp(appId) {
  return db.prepare("SELECT * FROM apps WHERE id = ?").get(appId);
}

function getTask(taskId) {
  return db.prepare("SELECT * FROM rectification_tasks WHERE id = ?").get(taskId);
}

function createApp(name, packageName, vendor, status = "normal") {
  const result = db
    .prepare(
      "INSERT INTO apps (name, package_name, vendor, category, status) VALUES (?, ?, ?, '工具软件', ?)",
    )
    .run(name, packageName, vendor, status);
  return result.lastInsertRowid;
}

function createViolation(appId, type, severity, status = "open") {
  const result = db
    .prepare(
      "INSERT INTO violations (app_id, type, severity, description, status) VALUES (?, ?, ?, ?, ?)",
    )
    .run(appId, type, severity, "测试违规描述", status);
  return result.lastInsertRowid;
}

describe("整改闭环核心流程测试", () => {
  describe("场景一：完整闭环 - 建任务→派单→提交→复查通过", () => {
    let appId;
    let violationId;

    beforeAll(() => {
      appId = createApp("闭环测试应用A", "com.test.closedloop1", "星辰科技", "normal");
      violationId = createViolation(appId, "隐私合规", "medium");
    });

    test("步骤1：创建整改任务，应用进入整改中状态", async () => {
      const res = await request.post("/api/tasks").send({
        app_id: appId,
        violation_id: violationId,
        title: "隐私合规问题整改",
        items: ["移除违规收集", "补充隐私政策"],
        deadline: futureDaysFromNow(10),
        assignee_id: 3,
        assigner_id: 1,
      });
      expect(res.status).toBe(201);
      expect(res.body.status).toBe("pending");

      const app = getApp(appId);
      expect(["rectifying", "restricted", "offline"]).toContain(app.status);
      expect(app.status).not.toBe("normal");
    });

    test("步骤2：厂商提交整改，任务进入 submitted，应用仍非 normal", async () => {
      const task = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id DESC LIMIT 1")
        .get(appId);

      const res = await request.put(`/api/tasks/${task.id}/submit`).send({
        rectification_desc: "已完成全部整改项",
        evidence: "整改截图链接",
      });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("submitted");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("步骤3：复查通过，任务变 passed；违规清零后应用解除限制回 normal", async () => {
      const task = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id DESC LIMIT 1")
        .get(appId);

      const res = await request.put(`/api/tasks/${task.id}/review`).send({
        status: "passed",
        review_comment: "整改到位，通过",
        reviewer_id: 1,
      });
      expect(res.status).toBe(200);

      const updatedTask = getTask(task.id);
      expect(updatedTask.status).toBe("passed");
      expect(updatedTask.reviewer_id).toBe(1);
      expect(updatedTask.review_comment).toBe("整改到位，通过");

      const app = getApp(appId);
      expect(app.status).toBe("normal");
    });
  });

  describe("场景二：复查打回 - 任务和应用状态变化", () => {
    let appId;
    let violationId;

    beforeAll(() => {
      appId = createApp("打回测试应用B", "com.test.reject1", "云翔网络", "normal");
      violationId = createViolation(appId, "广告违规", "high");
    });

    test("先创建任务并提交", async () => {
      const createRes = await request.post("/api/tasks").send({
        app_id: appId,
        violation_id: violationId,
        title: "广告违规整改",
        items: ["移除强制弹窗广告"],
        deadline: futureDaysFromNow(7),
        assignee_id: 4,
        assigner_id: 2,
      });
      expect(createRes.status).toBe(201);

      const taskId = createRes.body.id;
      const submitRes = await request.put(`/api/tasks/${taskId}/submit`).send({
        rectification_desc: "已部分整改",
        evidence: "截图",
      });
      expect(submitRes.status).toBe(200);
    });

    test("复查打回：任务状态变 rejected，应用仍处于非 normal 状态", async () => {
      const task = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id DESC LIMIT 1")
        .get(appId);

      const res = await request.put(`/api/tasks/${task.id}/review`).send({
        status: "rejected",
        review_comment: "整改不彻底，重新整改",
        reviewer_id: 2,
      });
      expect(res.status).toBe(200);

      const updatedTask = getTask(task.id);
      expect(updatedTask.status).toBe("rejected");
      expect(updatedTask.review_comment).toBe("整改不彻底，重新整改");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("被打回后允许重新提交", async () => {
      const task = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id DESC LIMIT 1")
        .get(appId);

      const res = await request.put(`/api/tasks/${task.id}/submit`).send({
        rectification_desc: "这次彻底整改好了",
        evidence: "完整整改证据",
      });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("submitted");
    });
  });

  describe("场景三：多任务组合 - 全办结且全复查通过才解除限制", () => {
    let appId;
    let v1, v2, v3;

    beforeAll(() => {
      appId = createApp("多任务应用C", "com.test.multitask", "星辰科技", "normal");
      v1 = createViolation(appId, "隐私合规", "low");
      v2 = createViolation(appId, "内容违规", "medium");
      v3 = createViolation(appId, "广告问题", "low");
    });

    test("名下 3 个任务全创建，应用进入非 normal 状态", async () => {
      for (let i = 1; i <= 3; i++) {
        const res = await request.post("/api/tasks").send({
          app_id: appId,
          violation_id: i === 1 ? v1 : i === 2 ? v2 : v3,
          title: `整改任务${i}`,
          items: [`整改项${i}`],
          deadline: futureDaysFromNow(5 + i),
          assignee_id: 3,
          assigner_id: 1,
        });
        expect(res.status).toBe(201);
      }

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("只通过 1 个任务，剩 2 个未办结：应用不能解除限制", async () => {
      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);
      expect(tasks.length).toBe(3);

      await request.put(`/api/tasks/${tasks[0].id}/submit`).send({
        rectification_desc: "整改完成",
      });
      const reviewRes = await request.put(`/api/tasks/${tasks[0].id}/review`).send({
        status: "passed",
        review_comment: "通过",
        reviewer_id: 1,
      });
      expect(reviewRes.status).toBe(200);
      expect(getTask(tasks[0].id).status).toBe("passed");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("第 2 个任务复查打回，剩 1 个 pending + 1 个 rejected：应用仍不能解除", async () => {
      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);

      await request.put(`/api/tasks/${tasks[1].id}/submit`).send({
        rectification_desc: "已整改",
      });
      const reviewRes = await request.put(`/api/tasks/${tasks[1].id}/review`).send({
        status: "rejected",
        review_comment: "打回重做",
        reviewer_id: 2,
      });
      expect(reviewRes.status).toBe(200);
      expect(getTask(tasks[1].id).status).toBe("rejected");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("被打回的任务重提并通过，第 3 个也通过：全部办结且全复查通过 → 应用解除限制回 normal", async () => {
      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);

      await request.put(`/api/tasks/${tasks[1].id}/submit`).send({
        rectification_desc: "重新整改",
      });
      await request.put(`/api/tasks/${tasks[1].id}/review`).send({
        status: "passed",
        review_comment: "这次通过",
        reviewer_id: 1,
      });

      await request.put(`/api/tasks/${tasks[2].id}/submit`).send({
        rectification_desc: "整改完成",
      });
      await request.put(`/api/tasks/${tasks[2].id}/review`).send({
        status: "passed",
        review_comment: "通过",
        reviewer_id: 1,
      });

      expect(getTask(tasks[0].id).status).toBe("passed");
      expect(getTask(tasks[1].id).status).toBe("passed");
      expect(getTask(tasks[2].id).status).toBe("passed");

      const app = getApp(appId);
      expect(app.status).toBe("normal");
    });
  });

  describe("场景四：边界 - 剩任务未办结绝不能提前解除", () => {
    let appId;
    let v1, v2;

    beforeAll(() => {
      appId = createApp("边界测试应用D", "com.test.boundary1", "云翔网络", "normal");
      v1 = createViolation(appId, "隐私问题", "medium");
      v2 = createViolation(appId, "广告问题", "medium");
    });

    test("创建 2 个任务，只办结其中 1 个：应用不能解除", async () => {
      const vids = [v1, v2];
      for (let i = 1; i <= 2; i++) {
        const res = await request.post("/api/tasks").send({
          app_id: appId,
          violation_id: vids[i - 1],
          title: `边界任务${i}`,
          items: [`项${i}`],
          deadline: futureDaysFromNow(3),
          assignee_id: 4,
          assigner_id: 1,
        });
        expect(res.status).toBe(201);
      }

      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);

      await request.put(`/api/tasks/${tasks[0].id}/submit`).send({
        rectification_desc: "改好了",
      });
      await request.put(`/api/tasks/${tasks[0].id}/review`).send({
        status: "passed",
        review_comment: "ok",
        reviewer_id: 1,
      });

      expect(getTask(tasks[0].id).status).toBe("passed");
      expect(getTask(tasks[1].id).status).toBe("pending");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("任务 1 passed + 任务 2 submitted（未复查）：仍然不能解除", async () => {
      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);

      await request.put(`/api/tasks/${tasks[1].id}/submit`).send({
        rectification_desc: "改好了",
      });
      expect(getTask(tasks[1].id).status).toBe("submitted");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });
  });

  describe("场景五：边界 - 有任务被打回时应用状态正确流转", () => {
    let appId;
    let v1, v2;

    beforeAll(() => {
      appId = createApp("打回转场应用E", "com.test.rejectflow", "星辰科技", "normal");
      v1 = createViolation(appId, "内容问题", "high");
      v2 = createViolation(appId, "版权问题", "medium");
    });

    test("两个任务都提交后，一个通过一个打回：应用不能解除限制", async () => {
      const vids = [v1, v2];
      for (let i = 1; i <= 2; i++) {
        await request.post("/api/tasks").send({
          app_id: appId,
          violation_id: vids[i - 1],
          title: `打回转场任务${i}`,
          items: [`项${i}`],
          deadline: futureDaysFromNow(5),
          assignee_id: 3,
          assigner_id: 1,
        });
      }

      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);

      await request.put(`/api/tasks/${tasks[0].id}/submit`).send({
        rectification_desc: "整改",
      });
      await request.put(`/api/tasks/${tasks[0].id}/review`).send({
        status: "passed",
        review_comment: "通过",
        reviewer_id: 1,
      });

      await request.put(`/api/tasks/${tasks[1].id}/submit`).send({
        rectification_desc: "整改",
      });
      await request.put(`/api/tasks/${tasks[1].id}/review`).send({
        status: "rejected",
        review_comment: "打回",
        reviewer_id: 2,
      });

      expect(getTask(tasks[0].id).status).toBe("passed");
      expect(getTask(tasks[1].id).status).toBe("rejected");

      const app = getApp(appId);
      expect(app.status).not.toBe("normal");
    });

    test("打回任务重提通过，两个都 passed：应用解除限制回 normal", async () => {
      const tasks = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id")
        .all(appId);

      await request.put(`/api/tasks/${tasks[1].id}/submit`).send({
        rectification_desc: "重新整改",
      });
      await request.put(`/api/tasks/${tasks[1].id}/review`).send({
        status: "passed",
        review_comment: "这次通过",
        reviewer_id: 1,
      });

      expect(getTask(tasks[0].id).status).toBe("passed");
      expect(getTask(tasks[1].id).status).toBe("passed");

      const app = getApp(appId);
      expect(app.status).toBe("normal");
    });
  });

  describe("场景六：单任务多次打回重提 - 最终通过后解除限制", () => {
    let appId;
    let v1;

    beforeAll(() => {
      appId = createApp("多次打回应用F", "com.test.multireject", "云翔网络", "normal");
      v1 = createViolation(appId, "严重违规", "high");
    });

    test("连续 3 次打回，每次应用都保持非 normal", async () => {
      const createRes = await request.post("/api/tasks").send({
        app_id: appId,
        violation_id: v1,
        title: "多次打回任务",
        items: ["彻底整改"],
        deadline: futureDaysFromNow(20),
        assignee_id: 4,
        assigner_id: 2,
      });
      const taskId = createRes.body.id;

      for (let i = 1; i <= 3; i++) {
        await request.put(`/api/tasks/${taskId}/submit`).send({
          rectification_desc: `第${i}次整改`,
        });
        await request.put(`/api/tasks/${taskId}/review`).send({
          status: "rejected",
          review_comment: `第${i}次打回`,
          reviewer_id: i % 2 === 1 ? 1 : 2,
        });
        expect(getTask(taskId).status).toBe("rejected");
        expect(getApp(appId).status).not.toBe("normal");
      }
    });

    test("第 4 次提交并复查通过：应用解除限制回 normal", async () => {
      const task = db
        .prepare("SELECT * FROM rectification_tasks WHERE app_id = ? ORDER BY id DESC LIMIT 1")
        .get(appId);

      await request.put(`/api/tasks/${task.id}/submit`).send({
        rectification_desc: "第4次彻底整改完成",
      });
      await request.put(`/api/tasks/${task.id}/review`).send({
        status: "passed",
        review_comment: "最终通过",
        reviewer_id: 1,
      });

      expect(getTask(task.id).status).toBe("passed");
      expect(getApp(appId).status).toBe("normal");
    });
  });
});
