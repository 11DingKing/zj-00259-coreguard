import json
import sqlite3
import os

data_dir = 'data'
os.makedirs(data_dir, exist_ok=True)
db_path = os.path.join(data_dir, 'coreguard.db')

if os.path.exists(db_path):
    os.remove(db_path)

conn = sqlite3.connect(db_path)
c = conn.cursor()

c.executescript("""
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
""")

users = [
    (1, '张治理', 'governance', '监管平台', '13800000001', 'zhang@govern.gov'),
    (2, '李监管', 'governance', '监管平台', '13800000002', 'li@govern.gov'),
    (3, '王对接', 'vendor', '星辰科技', '13900000001', 'wang@startech.com'),
    (4, '赵经理', 'vendor', '云翔网络', '13900000002', 'zhao@yunxiang.com'),
    (5, '陈工', 'vendor', '蓝海软件', '13900000003', 'chen@blueocean.com'),
    (6, '刘负责人', 'vendor', '微光互动', '13900000004', 'liu@weiguang.com'),
]
c.executemany('INSERT INTO users VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP)', users)

apps = [
    (1, '星辰直播', 'com.star.live', '星辰科技', '视频娱乐', 'rectifying', '热门直播应用，涵盖游戏、娱乐、电商等品类', '3.2.1'),
    (2, '云翔浏览器', 'com.yunxiang.browser', '云翔网络', '工具软件', 'restricted', '快速安全的手机浏览器', '5.8.0'),
    (3, '蓝海小说', 'com.blueocean.novel', '蓝海软件', '阅读教育', 'rectifying', '海量小说免费阅读应用', '2.5.3'),
    (4, '微光相机', 'com.weiguang.camera', '微光互动', '摄影图像', 'normal', '美颜相机与图片编辑工具', '4.1.2'),
    (5, '星辰购物', 'com.star.shop', '星辰科技', '电商购物', 'offline', '综合电商购物平台', '1.9.0'),
    (6, '云翔音乐', 'com.yunxiang.music', '云翔网络', '音频娱乐', 'normal', '在线音乐播放与下载', '3.0.5'),
]
c.executemany('INSERT INTO apps (id,name,package_name,vendor,category,status,description,version) VALUES (?,?,?,?,?,?,?,?)', apps)

violations = [
    (1, 1, '隐私合规', 'high', '未经用户同意收集通讯录信息，违反个人信息保护法', '2026-05-20 10:30:00', 'open'),
    (2, 1, '内容违规', 'medium', '直播间存在低俗内容，审核机制不完善', '2026-05-25 14:20:00', 'open'),
    (3, 2, '广告违规', 'high', '弹窗广告无法关闭，强制推送商业广告', '2026-05-15 09:00:00', 'open'),
    (4, 2, '隐私合规', 'medium', '申请不必要的位置权限', '2026-05-18 16:45:00', 'rectified'),
    (5, 3, '版权问题', 'critical', '大量盗版小说上架，侵犯著作权', '2026-05-10 11:00:00', 'open'),
    (6, 3, '内容违规', 'high', '存在色情低俗内容章节', '2026-05-22 08:30:00', 'open'),
    (7, 5, '欺诈行为', 'critical', '虚假促销活动，诱导消费', '2026-05-08 15:30:00', 'open'),
    (8, 5, '隐私合规', 'high', '过度收集用户个人信息', '2026-05-12 10:00:00', 'open'),
]
c.executemany('INSERT INTO violations (id,app_id,type,severity,description,discovered_at,status) VALUES (?,?,?,?,?,?,?)', violations)

tasks = [
    (1, 1, 1, '通讯录隐私合规整改', json.dumps(['移除未经授权的通讯录收集功能','补充隐私政策说明','提供用户数据删除渠道']), '2026-06-20 23:59:59', 3, 1, 'pending', None, None, None, None, None, None, 0, None, None, None, None, None, None, 'yellow', 0),
    (2, 1, 2, '直播内容低俗问题整改', json.dumps(['加强直播间内容审核','增加AI识别拦截机制','完善举报处理流程','对违规主播进行处罚']), '2026-06-25 23:59:59', 3, 1, 'submitted', '已完成以下整改：1. 新增20人审核团队7*24小时轮班；2. 接入AI内容识别系统，识别准确率达95%；3. 优化举报处理流程，承诺24小时内处理；4. 已封禁违规主播12个。', '审核团队架构图、AI系统检测报告、违规主播处理清单', '2026-06-10 16:30:00', None, None, None, 1, None, None, None, None, None, 'yellow', 0),
    (3, 2, 3, '弹窗广告违规整改', json.dumps(['移除无法关闭的弹窗广告','设置广告关闭开关','减少广告推送频率']), '2026-06-15 23:59:59', 4, 2, 'rejected', '已移除大部分弹窗广告，保留少量必要的推广内容，增加了关闭按钮。', '新版安装包截图、广告配置说明', '2026-06-05 10:00:00', 2, '整改不彻底，仍有诱导点击广告，要求全部移除强制弹窗广告，重新整改。', '2026-06-08 14:20:00', 1, None, None, None, None, None, 'red', -3),
    (4, 2, 4, '位置权限优化', json.dumps(['移除不必要的后台位置获取','调整权限申请时机','增加权限说明']), '2026-05-30 23:59:59', 4, 2, 'passed', '已完成位置权限优化：1. 移除后台位置获取功能；2. 权限申请调整为使用时申请；3. 增加了详细的权限使用说明。', '权限配置代码截图、用户授权界面截图', '2026-05-28 09:30:00', 2, '整改到位，符合要求，予以通过。', '2026-05-29 11:00:00', 0, None, None, None, None, None, 'green', 0),
    (5, 3, 5, '盗版小说版权问题整改', json.dumps(['立即下架所有盗版小说','建立版权审核机制','与正版内容方签约合作']), '2026-06-10 23:59:59', 5, 1, 'pending', None, None, None, None, None, None, 1, None, None, None, None, None, 'red', -5),
    (6, 3, 6, '低俗内容清理整改', json.dumps(['全面清理低俗内容章节','加强内容审核','建立作者准入机制']), '2026-06-18 23:59:59', 5, 1, 'submitted', '已开展全面内容清查：1. 下架低俗小说237本；2. 新增审核人员15名；3. 建立作者实名认证体系；4. 上线内容预审系统。', '下架清单、审核团队配置、作者认证流程', '2026-06-11 18:00:00', None, None, None, 1, None, None, None, None, None, 'red', -5),
    (7, 5, 7, '虚假促销欺诈整改', json.dumps(['立即停止虚假促销活动','退还用户损失','建立活动审核机制']), '2026-06-05 23:59:59', 3, 1, 'submitted', '已全面停止违规促销活动，正在进行用户退款工作，已完成80%用户退款。', '活动下线通知、退款进度表', '2026-06-03 12:00:00', None, None, None, 1, None, None, None, None, None, 'yellow', 0),
    (8, 5, 8, '用户信息过度收集整改', json.dumps(['减少非必要信息收集项','优化隐私政策','提供账号注销功能']), '2026-06-08 23:59:59', 3, 1, 'pending', None, None, None, None, None, None, 1, None, None, None, None, None, 'yellow', 0),
]
c.executemany('INSERT INTO rectification_tasks (id,app_id,violation_id,title,items,deadline,assignee_id,assigner_id,status,rectification_desc,evidence,submitted_at,reviewer_id,review_comment,reviewed_at,review_signoff_required,reviewer1_id,reviewer1_comment,reviewer1_at,reviewer2_id,reviewer2_comment,reviewer2_at,credit_level_when_created,deadline_adjusted_days) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', tasks)

credit_scores = [
    ('星辰科技', 78, 'yellow'),
    ('云翔网络', 72, 'yellow'),
    ('蓝海软件', 55, 'red'),
    ('微光互动', 100, 'green'),
]
c.executemany('INSERT INTO vendor_credit_scores (vendor, score, level) VALUES (?,?,?)', credit_scores)

credit_logs = [
    ('星辰科技', None, None, 'init', 0, 100, 100, '初始信用分'),
    ('云翔网络', None, None, 'init', 0, 100, 100, '初始信用分'),
    ('蓝海软件', None, None, 'init', 0, 100, 100, '初始信用分'),
    ('微光互动', None, None, 'init', 0, 100, 100, '初始信用分'),
    ('云翔网络', 4, 2, 'pass_on_time', 5, 100, 105, '任务#4按期复查通过：位置权限优化'),
    ('云翔网络', 3, 2, 'rejected', -10, 105, 95, '任务#3被打回：弹窗广告违规整改'),
    ('云翔网络', None, 2, 'restricted', -15, 95, 80, '应用「云翔浏览器」被限制推荐'),
    ('云翔网络', None, 2, 'overdue', -8, 80, 72, '存在逾期未完成任务'),
    ('蓝海软件', None, 3, 'offline', -25, 100, 75, '应用「蓝海小说」版权问题严重'),
    ('蓝海软件', None, 3, 'rejected', -12, 75, 63, '历史整改被打回记录'),
    ('蓝海软件', 5, 3, 'overdue', -8, 63, 55, '任务#5逾期：盗版小说版权问题整改'),
    ('星辰科技', None, 1, 'restricted', -12, 100, 88, '应用「星辰购物」被暂时下架'),
    ('星辰科技', 7, 5, 'offline', -10, 88, 78, '应用「星辰购物」下架关联扣分'),
]
c.executemany('INSERT INTO vendor_credit_logs (vendor, task_id, app_id, change_type, score_change, score_before, score_after, description) VALUES (?,?,?,?,?,?,?,?)', credit_logs)

conn.commit()

print('数据库初始化完成！')
print('- 用户:', c.execute('SELECT COUNT(*) FROM users').fetchone()[0], '个')
print('- 应用:', c.execute('SELECT COUNT(*) FROM apps').fetchone()[0], '个')
print('- 违规记录:', c.execute('SELECT COUNT(*) FROM violations').fetchone()[0], '条')
print('- 整改任务:', c.execute('SELECT COUNT(*) FROM rectification_tasks').fetchone()[0], '个')
print('- 厂商信用分记录:', c.execute('SELECT COUNT(*) FROM vendor_credit_scores').fetchone()[0], '条')
print('- 信用分变动日志:', c.execute('SELECT COUNT(*) FROM vendor_credit_logs').fetchone()[0], '条')
for row in c.execute('SELECT vendor, score, level FROM vendor_credit_scores ORDER BY score DESC'):
    level_text = {'green': '绿牌', 'yellow': '黄牌', 'red': '红牌'}[row[2]]
    print(f'  · {row[0]}: {row[1]}分 [{level_text}]')

conn.close()
