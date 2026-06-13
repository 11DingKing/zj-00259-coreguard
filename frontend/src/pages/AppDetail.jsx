import React, { useState, useEffect } from "react";
import {
  Card,
  Tag,
  Button,
  Space,
  List,
  Progress,
  Modal,
  Form,
  Input,
  DatePicker,
  Select,
  Tabs,
  Descriptions,
  message,
  Timeline,
  Tooltip,
  Alert,
  Avatar,
} from "antd";
import {
  ArrowLeftOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  TrophyOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import {
  getAppDetail,
  createTask,
  submitTask,
  reviewTask,
  getUsers,
  getVendorCreditLevel,
  updateAppStatus,
} from "../api";

const { TextArea } = Input;
const { Option } = Select;
const { TabPane } = Tabs;

const AppDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [submitModalVisible, setSubmitModalVisible] = useState(false);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [vendorUsers, setVendorUsers] = useState([]);
  const [governanceUsers, setGovernanceUsers] = useState([]);
  const [vendorCreditInfo, setVendorCreditInfo] = useState(null);
  const [createForm] = Form.useForm();
  const [submitForm] = Form.useForm();
  const [reviewForm] = Form.useForm();
  const [reviewResult, setReviewResult] = useState("passed");

  useEffect(() => {
    loadAppDetail();
    loadVendorUsers();
  }, [id]);

  const loadAppDetail = async () => {
    setLoading(true);
    try {
      const data = await getAppDetail(id);
      setApp(data);
    } catch (err) {
      console.error("加载应用详情失败", err);
      message.error("加载应用详情失败");
    } finally {
      setLoading(false);
    }
  };

  const loadVendorUsers = async () => {
    try {
      const [vendors, governances] = await Promise.all([
        getUsers({ role: "vendor" }),
        getUsers({ role: "governance" }),
      ]);
      setVendorUsers(vendors);
      setGovernanceUsers(governances);
      if (governances.length > 0) {
        createForm.setFieldsValue({ assigner_id: governances[0].id });
      }
    } catch (err) {
      console.error("加载用户列表失败", err);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      normal: "green",
      rectifying: "gold",
      restricted: "orange",
      offline: "red",
      pending: "default",
      submitted: "blue",
      passed: "green",
      rejected: "red",
      open: "red",
      rectified: "green",
      closed: "default",
    };
    return colors[status] || "default";
  };

  const getStatusText = (status) => {
    const texts = {
      normal: "正常",
      rectifying: "整改中",
      restricted: "限制推荐",
      offline: "暂时下架",
      pending: "待整改",
      submitted: "待复查",
      passed: "已通过",
      rejected: "已打回",
      open: "未整改",
      rectified: "已整改",
      closed: "已关闭",
    };
    return texts[status] || status;
  };

  const getSeverityColor = (severity) => {
    const colors = {
      low: "green",
      medium: "gold",
      high: "orange",
      critical: "red",
    };
    return colors[severity] || "default";
  };

  const getSeverityText = (severity) => {
    const texts = {
      low: "低",
      medium: "中",
      high: "高",
      critical: "严重",
    };
    return texts[severity] || severity;
  };

  const handleCreateTask = async () => {
    try {
      const values = await createForm.validateFields();
      const items = values.items.split("\n").filter((item) => item.trim());
      await createTask({
        app_id: id,
        title: values.title,
        items: items,
        deadline: values.deadline.format("YYYY-MM-DD HH:mm:ss"),
        assignee_id: values.assignee_id,
        assigner_id: values.assigner_id,
      });
      message.success("整改任务创建成功");
      setCreateModalVisible(false);
      createForm.resetFields();
      loadAppDetail();
    } catch (err) {
      if (err.errorFields) return;
      console.error("创建任务失败", err);
      message.error("创建任务失败");
    }
  };

  const handleSubmitTask = async () => {
    try {
      const values = await submitForm.validateFields();
      await submitTask(selectedTask.id, {
        rectification_desc: values.rectification_desc,
        evidence: values.evidence,
      });
      message.success("整改提交成功");
      setSubmitModalVisible(false);
      submitForm.resetFields();
      setSelectedTask(null);
      loadAppDetail();
    } catch (err) {
      if (err.errorFields) return;
      console.error("提交整改失败", err);
      message.error("提交整改失败");
    }
  };

  const handleReviewTask = async () => {
    try {
      const values = await reviewForm.validateFields();
      const result = await reviewTask(selectedTask.id, {
        status: reviewResult,
        review_comment: values.review_comment,
        reviewer_id: values.reviewer_id,
      });
      if (result.signoff_status === "first_review_done") {
        message.info(
          result.message || "第一位复查人已签审，等待第二位复查人会签",
        );
      } else {
        message.success(reviewResult === "passed" ? "复查通过" : "已打回");
      }
      setReviewModalVisible(false);
      reviewForm.resetFields();
      setSelectedTask(null);
      loadAppDetail();
    } catch (err) {
      if (err.errorFields) return;
      console.error("复查失败", err);
      message.error(err.response?.data?.error || "复查失败");
    }
  };

  const openSubmitModal = (task) => {
    setSelectedTask(task);
    submitForm.setFieldsValue({
      rectification_desc: task.rectification_desc || "",
      evidence: task.evidence || "",
    });
    setSubmitModalVisible(true);
  };

  const openReviewModal = (task) => {
    setSelectedTask(task);
    reviewForm.setFieldsValue({
      review_comment: task.review_comment || "",
    });
    setReviewModalVisible(true);
  };

  const getLevelLabel = (level) => {
    const labels = { green: "绿牌", yellow: "黄牌", red: "红牌" };
    return labels[level] || level;
  };

  const getSignoffProgress = (task) => {
    if (!task.review_signoff_required) return null;
    let signed = 0;
    if (task.reviewer1_id) signed++;
    if (task.reviewer2_id) signed++;
    return { signed, total: 2 };
  };

  const openCreateModal = async () => {
    if (app?.vendor) {
      try {
        const creditInfo = await getVendorCreditLevel(app.vendor);
        setVendorCreditInfo(creditInfo);
      } catch (err) {
        console.error("获取厂商信用信息失败", err);
      }
    }
    setCreateModalVisible(true);
  };

  const handleStatusChange = async (newStatus) => {
    try {
      await updateAppStatus(id, newStatus);
      message.success("状态更新成功");
      loadAppDetail();
    } catch (err) {
      console.error("更新状态失败", err);
      message.error("更新状态失败");
    }
  };

  const getProgress = () => {
    if (!app?.tasks?.length) return 0;
    const passed = app.tasks.filter((t) => t.status === "passed").length;
    return Math.round((passed / app.tasks.length) * 100);
  };

  if (!app) {
    return <div style={{ padding: 24 }}>加载中...</div>;
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/apps")}>
          返回列表
        </Button>
        <h2 style={{ margin: 0 }}>{app.name}</h2>
        <Select
          value={app.status}
          onChange={handleStatusChange}
          style={{ width: 140 }}
        >
          <Option value="normal">
            <Tag color="green">正常</Tag>
          </Option>
          <Option value="rectifying">
            <Tag color="gold">整改中</Tag>
          </Option>
          <Option value="restricted">
            <Tag color="orange">限制推荐</Tag>
          </Option>
          <Option value="offline">
            <Tag color="red">暂时下架</Tag>
          </Option>
        </Select>
      </Space>

      <Card style={{ marginBottom: 16 }}>
        <Descriptions column={3}>
          <Descriptions.Item label="包名">{app.package_name}</Descriptions.Item>
          <Descriptions.Item label="厂商">{app.vendor}</Descriptions.Item>
          <Descriptions.Item label="分类">{app.category}</Descriptions.Item>
          <Descriptions.Item label="版本">{app.version}</Descriptions.Item>
          <Descriptions.Item label="违规记录">
            <span style={{ color: "#f5222d" }}>
              {app.violations?.filter((v) => v.status === "open").length || 0}
            </span>
            <span style={{ color: "#999" }}>
              /{app.violations?.length || 0}
            </span>
          </Descriptions.Item>
          <Descriptions.Item label="整改任务">
            {app.tasks?.length || 0} 个
          </Descriptions.Item>
        </Descriptions>
        <div style={{ marginTop: 16 }}>
          <div style={{ marginBottom: 8 }}>
            整改进度 <span style={{ color: "#52c41a" }}>{getProgress()}%</span>
          </div>
          <Progress percent={getProgress()} />
        </div>
      </Card>

      <Card>
        <Tabs defaultActiveKey="tasks">
          <TabPane tab="整改任务" key="tasks">
            <div style={{ marginBottom: 16 }}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openCreateModal}
              >
                新建整改任务
              </Button>
            </div>
            <List
              loading={loading}
              itemLayout="vertical"
              dataSource={app.tasks || []}
              renderItem={(task) => {
                const signoff = getSignoffProgress(task);
                return (
                  <List.Item key={task.id}>
                    <Card size="small">
                      <List.Item.Meta
                        title={
                          <Space wrap>
                            <span style={{ fontWeight: 500 }}>
                              {task.title}
                            </span>
                            <Tag color={getStatusColor(task.status)}>
                              {getStatusText(task.status)}
                            </Tag>
                            {task.credit_level_when_created && (
                              <Tag
                                color={
                                  task.credit_level_when_created === "green"
                                    ? "success"
                                    : task.credit_level_when_created ===
                                        "yellow"
                                      ? "warning"
                                      : "error"
                                }
                              >
                                <TrophyOutlined style={{ marginRight: 4 }} />
                                创建时：
                                {getLevelLabel(task.credit_level_when_created)}
                              </Tag>
                            )}
                            {task.review_signoff_required && (
                              <Tooltip title="需要双人会签复查通过">
                                <Tag color="red">
                                  <CheckCircleOutlined
                                    style={{ marginRight: 4 }}
                                  />
                                  双人会签
                                  {signoff && (
                                    <span style={{ marginLeft: 4 }}>
                                      ({signoff.signed}/{signoff.total})
                                    </span>
                                  )}
                                </Tag>
                              </Tooltip>
                            )}
                            {task.deadline_adjusted_days < 0 && (
                              <Tooltip
                                title={`截止时间缩短 ${Math.abs(
                                  task.deadline_adjusted_days,
                                )} 天`}
                              >
                                <Tag color="orange">
                                  <ClockCircleOutlined
                                    style={{ marginRight: 4 }}
                                  />
                                  截止缩短{" "}
                                  {Math.abs(task.deadline_adjusted_days)}天
                                </Tag>
                              </Tooltip>
                            )}
                          </Space>
                        }
                        description={
                          <Space
                            direction="vertical"
                            size="small"
                            style={{ width: "100%" }}
                          >
                            <div>
                              <span style={{ color: "#999" }}>整改项：</span>
                              <ul style={{ margin: "4px 0 0 20px" }}>
                                {task.items?.map((item, idx) => (
                                  <li key={idx}>{item}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <span style={{ color: "#999" }}>对接人：</span>
                              {task.assignee_name || "-"}
                            </div>
                            <div>
                              <span style={{ color: "#999" }}>截止时间：</span>
                              {task.deadline}
                            </div>
                            {signoff && (
                              <div
                                style={{
                                  padding: "8px 12px",
                                  background: "#fafafa",
                                  borderRadius: 4,
                                }}
                              >
                                <div
                                  style={{ fontWeight: 500, marginBottom: 8 }}
                                >
                                  会签进度：{signoff.signed}/{signoff.total}
                                </div>
                                <Progress
                                  percent={
                                    (signoff.signed / signoff.total) * 100
                                  }
                                  size="small"
                                  status={
                                    signoff.signed === 2
                                      ? "success"
                                      : signoff.signed === 1
                                        ? "active"
                                        : "exception"
                                  }
                                />
                                <Space
                                  size="large"
                                  style={{ marginTop: 8, fontSize: 12 }}
                                >
                                  <span>
                                    第一位复查人：
                                    {task.reviewer1_name || (
                                      <span style={{ color: "#999" }}>
                                        等待签审
                                      </span>
                                    )}
                                  </span>
                                  <span>
                                    第二位复查人：
                                    {task.reviewer2_name || (
                                      <span style={{ color: "#999" }}>
                                        等待签审
                                      </span>
                                    )}
                                  </span>
                                </Space>
                                {task.reviewer1_comment && (
                                  <div
                                    style={{
                                      marginTop: 8,
                                      fontSize: 12,
                                      color: "#666",
                                    }}
                                  >
                                    第一位意见：{task.reviewer1_comment}
                                  </div>
                                )}
                                {task.reviewer2_comment && (
                                  <div
                                    style={{
                                      marginTop: 4,
                                      fontSize: 12,
                                      color: "#666",
                                    }}
                                  >
                                    第二位意见：{task.reviewer2_comment}
                                  </div>
                                )}
                              </div>
                            )}
                            {task.rectification_desc && (
                              <div>
                                <span style={{ color: "#999" }}>
                                  整改说明：
                                </span>
                                {task.rectification_desc}
                              </div>
                            )}
                            {task.evidence && (
                              <div>
                                <span style={{ color: "#999" }}>
                                  佐证材料：
                                </span>
                                {task.evidence}
                              </div>
                            )}
                            {task.review_comment && (
                              <div>
                                <span style={{ color: "#999" }}>
                                  复查意见：
                                </span>
                                {task.review_comment}
                              </div>
                            )}
                          </Space>
                        }
                      />
                      <div style={{ marginTop: 12 }}>
                        <Space>
                          {(task.status === "pending" ||
                            task.status === "rejected") && (
                            <Button
                              size="small"
                              onClick={() => openSubmitModal(task)}
                            >
                              提交整改
                            </Button>
                          )}
                          {task.status === "submitted" && (
                            <>
                              <Button
                                size="small"
                                type="primary"
                                icon={<CheckCircleOutlined />}
                                onClick={() => {
                                  setReviewResult("passed");
                                  openReviewModal(task);
                                }}
                              >
                                {signoff && signoff.signed >= 1
                                  ? signoff.signed === 1
                                    ? "会签通过（第二人）"
                                    : "通过"
                                  : "通过"}
                              </Button>
                              <Button
                                size="small"
                                danger
                                icon={<CloseCircleOutlined />}
                                onClick={() => {
                                  setReviewResult("rejected");
                                  openReviewModal(task);
                                }}
                              >
                                打回
                              </Button>
                            </>
                          )}
                        </Space>
                      </div>
                    </Card>
                  </List.Item>
                );
              }}
            />
          </TabPane>

          <TabPane tab="违规记录" key="violations">
            <Timeline
              items={app.violations?.map((v) => ({
                color: v.status === "open" ? "red" : "green",
                children: (
                  <div>
                    <Space>
                      <span style={{ fontWeight: 500 }}>{v.type}</span>
                      <Tag color={getSeverityColor(v.severity)}>
                        {getSeverityText(v.severity)}
                      </Tag>
                      <Tag color={getStatusColor(v.status)}>
                        {getStatusText(v.status)}
                      </Tag>
                    </Space>
                    <p style={{ marginTop: 8, color: "#666" }}>
                      {v.description}
                    </p>
                    <div style={{ fontSize: 12, color: "#999" }}>
                      发现时间：{v.discovered_at}
                    </div>
                  </div>
                ),
              }))}
            />
          </TabPane>
        </Tabs>
      </Card>

      <Modal
        title="新建整改任务"
        open={createModalVisible}
        onOk={handleCreateTask}
        onCancel={() => setCreateModalVisible(false)}
        width={650}
      >
        {vendorCreditInfo && (
          <Card
            size="small"
            style={{
              marginBottom: 16,
              background:
                vendorCreditInfo.level === "green"
                  ? "#f6ffed"
                  : vendorCreditInfo.level === "yellow"
                    ? "#fffbe6"
                    : "#fff1f0",
              borderColor:
                vendorCreditInfo.level === "green"
                  ? "#52c41a"
                  : vendorCreditInfo.level === "yellow"
                    ? "#faad14"
                    : "#f5222d",
            }}
          >
            <Space direction="vertical" size={8} style={{ width: "100%" }}>
              <Space>
                <span style={{ fontWeight: 500 }}>厂商：</span>
                <span>{vendorCreditInfo.vendor}</span>
                <Tag
                  color={
                    vendorCreditInfo.level === "green"
                      ? "success"
                      : vendorCreditInfo.level === "yellow"
                        ? "warning"
                        : "error"
                  }
                >
                  {vendorCreditInfo.level_label}
                </Tag>
                <span>
                  信用分：
                  <span
                    style={{
                      fontWeight: 600,
                      color:
                        vendorCreditInfo.level === "green"
                          ? "#52c41a"
                          : vendorCreditInfo.level === "yellow"
                            ? "#faad14"
                            : "#f5222d",
                    }}
                  >
                    {vendorCreditInfo.score}
                  </span>
                </span>
              </Space>
              <div
                style={{
                  padding: "8px 12px",
                  background: "rgba(255,255,255,0.8)",
                  borderRadius: 4,
                }}
              >
                <div style={{ fontWeight: 500, marginBottom: 4 }}>
                  管控规则：
                </div>
                <Space direction="vertical" size={2} style={{ fontSize: 12 }}>
                  <div>
                    <ClockCircleOutlined style={{ color: "#faad14" }} />{" "}
                    截止时间：
                    {vendorCreditInfo.control_rules?.deadlineShortenDays > 0 ? (
                      <span style={{ color: "#f5222d" }}>
                        将自动缩短{" "}
                        {vendorCreditInfo.control_rules.deadlineShortenDays} 天
                      </span>
                    ) : (
                      <span style={{ color: "#52c41a" }}>按常规设置</span>
                    )}
                  </div>
                  <div>
                    <CheckCircleOutlined
                      style={{
                        color: vendorCreditInfo.control_rules?.signoffRequired
                          ? "#f5222d"
                          : "#52c41a",
                      }}
                    />{" "}
                    复查要求：
                    {vendorCreditInfo.control_rules?.signoffRequired ? (
                      <span style={{ color: "#f5222d" }}>需双人会签通过</span>
                    ) : (
                      <span style={{ color: "#52c41a" }}>单人复查即可通过</span>
                    )}
                  </div>
                </Space>
              </div>
            </Space>
          </Card>
        )}
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="title"
            label="任务标题"
            rules={[{ required: true, message: "请输入任务标题" }]}
          >
            <Input placeholder="请输入任务标题" />
          </Form.Item>
          <Form.Item
            name="items"
            label="整改项（每行一项）"
            rules={[{ required: true, message: "请输入整改项" }]}
          >
            <TextArea rows={4} placeholder="请输入整改项，每行一项" />
          </Form.Item>
          <Form.Item
            name="deadline"
            label="截止时间"
            rules={[{ required: true, message: "请选择截止时间" }]}
          >
            <DatePicker showTime style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="assignee_id"
            label="对接人"
            rules={[{ required: true, message: "请选择对接人" }]}
          >
            <Select placeholder="请选择对接人">
              {vendorUsers.map((u) => (
                <Option key={u.id} value={u.id}>
                  {u.name}（{u.company}）
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            name="assigner_id"
            label="派发人"
            rules={[{ required: true, message: "请选择派发人" }]}
          >
            <Select placeholder="请选择派发人">
              {governanceUsers.map((u) => (
                <Option key={u.id} value={u.id}>
                  {u.name}
                </Option>
              ))}
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="提交整改"
        open={submitModalVisible}
        onOk={handleSubmitTask}
        onCancel={() => setSubmitModalVisible(false)}
        width={600}
      >
        <Form form={submitForm} layout="vertical">
          <Form.Item
            name="rectification_desc"
            label="整改说明"
            rules={[{ required: true, message: "请填写整改说明" }]}
          >
            <TextArea rows={4} placeholder="请详细描述整改情况" />
          </Form.Item>
          <Form.Item name="evidence" label="佐证材料">
            <TextArea rows={3} placeholder="请提供佐证材料说明" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          selectedTask?.review_signoff_required
            ? reviewResult === "passed"
              ? `会签复查通过（${
                  selectedTask.reviewer1_id ? "第二位" : "第一位"
                }复查人）`
              : `会签复查打回`
            : reviewResult === "passed"
              ? "复查通过"
              : "复查打回"
        }
        open={reviewModalVisible}
        onOk={handleReviewTask}
        onCancel={() => setReviewModalVisible(false)}
        okText={reviewResult === "passed" ? "确认通过" : "确认打回"}
        okButtonProps={{ danger: reviewResult === "rejected" }}
        width={650}
      >
        {selectedTask?.review_signoff_required && (
          <Alert
            message="双人会签复查"
            description={
              <Space direction="vertical" size={4} style={{ width: "100%" }}>
                <div>
                  当前进度：
                  {selectedTask.reviewer1_id ? 1 : 0}/2 人已签审
                </div>
                <div>
                  第一位复查人：
                  {selectedTask.reviewer1_name || (
                    <span style={{ color: "#faad14" }}>等待签审</span>
                  )}
                  {selectedTask.reviewer1_id && (
                    <span style={{ color: "#52c41a", marginLeft: 8 }}>
                      ✓ 已签审
                    </span>
                  )}
                </div>
                <div>
                  第二位复查人：
                  {selectedTask.reviewer2_name || (
                    <span style={{ color: "#faad14" }}>等待签审</span>
                  )}
                  {selectedTask.reviewer2_id && (
                    <span style={{ color: "#52c41a", marginLeft: 8 }}>
                      ✓ 已签审
                    </span>
                  )}
                </div>
                {!selectedTask.reviewer1_id && (
                  <div style={{ color: "#1890ff", fontSize: 12 }}>
                    您将作为第一位复查人签审，签审后还需第二位复查人会签通过。
                  </div>
                )}
                {selectedTask.reviewer1_id && !selectedTask.reviewer2_id && (
                  <div style={{ color: "#1890ff", fontSize: 12 }}>
                    您将作为第二位复查人会签，签审后任务正式生效。
                  </div>
                )}
              </Space>
            }
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        <Form form={reviewForm} layout="vertical">
          <Form.Item
            name="reviewer_id"
            label="复查人"
            rules={[{ required: true, message: "请选择复查人" }]}
          >
            <Select placeholder="请选择复查人">
              {governanceUsers.map((u) => (
                <Option key={u.id} value={u.id}>
                  {u.name}
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            name="review_comment"
            label="复查意见"
            rules={[{ required: true, message: "请填写复查意见" }]}
          >
            <TextArea rows={4} placeholder="请填写复查意见" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default AppDetail;
