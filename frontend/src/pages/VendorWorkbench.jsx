import React, { useState, useEffect } from "react";
import {
  Table,
  Tag,
  Select,
  Button,
  Space,
  Card,
  Row,
  Col,
  Statistic,
  Tabs,
  Modal,
  Form,
  Input,
  message,
  Alert,
  Tooltip,
  Drawer,
  List,
  Descriptions,
  Badge,
  Divider,
  Progress,
} from "antd";
import {
  UserOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  CloseCircleOutlined,
  SendOutlined,
  EyeOutlined,
  WarningOutlined,
  TrophyOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { getUsers, getUserTodos, batchSubmitTasks } from "../api";

const { Option } = Select;
const { TextArea } = Input;
const { TabPane } = Tabs;

const VendorWorkbench = () => {
  const [vendorUsers, setVendorUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [userInfo, setUserInfo] = useState(null);
  const [stats, setStats] = useState({});
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0,
  });
  const [status, setStatus] = useState("");
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [detailDrawerVisible, setDetailDrawerVisible] = useState(false);
  const [currentTask, setCurrentTask] = useState(null);
  const [form] = Form.useForm();

  useEffect(() => {
    loadVendorUsers();
  }, []);

  useEffect(() => {
    if (currentUserId) {
      loadTodos();
    }
  }, [currentUserId, status, pagination.current, pagination.pageSize]);

  const loadVendorUsers = async () => {
    try {
      const users = await getUsers({ role: "vendor" });
      setVendorUsers(users);
      if (users.length > 0) {
        setCurrentUserId(users[0].id);
      }
    } catch (err) {
      console.error("加载厂商用户失败", err);
    }
  };

  const loadTodos = async () => {
    if (!currentUserId) return;
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        pageSize: pagination.pageSize,
      };
      if (status) params.status = status;

      const data = await getUserTodos(currentUserId, params);
      setUserInfo(data.user);
      setStats(data.stats || {});
      setTasks(data.list || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
      setSelectedRowKeys([]);
    } catch (err) {
      console.error("加载待办列表失败", err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      pending: "default",
      submitted: "blue",
      passed: "green",
      rejected: "red",
    };
    return colors[status] || "default";
  };

  const getStatusText = (status) => {
    const texts = {
      pending: "待整改",
      submitted: "待复查",
      passed: "已通过",
      rejected: "已打回",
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

  const columns = [
    {
      title: "任务名称",
      dataIndex: "title",
      key: "title",
      width: 220,
      render: (text, record) => (
        <Space>
          <a
            onClick={() => {
              setCurrentTask(record);
              setDetailDrawerVisible(true);
            }}
          >
            {text}
          </a>
          {record.is_overdue && (
            <Tooltip title="已超期">
              <Badge color="red" />
            </Tooltip>
          )}
        </Space>
      ),
    },
    { title: "应用", dataIndex: "app_name", key: "app_name", width: 140 },
    { title: "厂商", dataIndex: "vendor", key: "vendor", width: 100 },
    {
      title: "违规类型",
      dataIndex: "violation_type",
      key: "violation_type",
      width: 110,
      render: (text, record) => (
        <Space>
          <span>{text || "-"}</span>
          {record.violation_severity && (
            <Tag color={getSeverityColor(record.violation_severity)}>
              {getSeverityText(record.violation_severity)}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: "派发人",
      dataIndex: "assigner_name",
      key: "assigner_name",
      width: 100,
    },
    {
      title: "截止时间",
      dataIndex: "deadline",
      key: "deadline",
      width: 170,
      render: (value, record) => (
        <Space>
          <span
            style={{
              color: record.is_overdue ? "#f5222d" : "inherit",
              fontWeight: record.is_overdue ? 500 : 400,
            }}
          >
            {dayjs(value).format("YYYY-MM-DD HH:mm")}
          </span>
          {record.is_overdue && (
            <Tooltip title="任务已超期">
              <WarningOutlined style={{ color: "#f5222d" }} />
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      key: "created_at",
      width: 160,
      render: (v) => dayjs(v).format("YYYY-MM-DD HH:mm"),
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 140,
      render: (s, record) => (
        <Space direction="vertical" size={4}>
          <Tag color={getStatusColor(s)}>{getStatusText(s)}</Tag>
          {record.review_signoff_required &&
            s === "submitted" &&
            record.reviewer1_id &&
            !record.reviewer2_id && (
              <Tag color="blue" style={{ fontSize: 11 }}>
                等待第二人会签
              </Tag>
            )}
        </Space>
      ),
    },
    {
      title: "创建时档位",
      dataIndex: "credit_level_when_created",
      key: "credit_level_when_created",
      width: 110,
      render: (level) => {
        if (!level) return "-";
        const labels = { green: "绿牌", yellow: "黄牌", red: "红牌" };
        const colors = { green: "success", yellow: "warning", red: "error" };
        return (
          <Tag color={colors[level]}>
            <TrophyOutlined style={{ marginRight: 4 }} />
            {labels[level]}
          </Tag>
        );
      },
    },
    {
      title: "管控规则",
      key: "control_rules",
      width: 140,
      render: (_, record) => (
        <Space direction="vertical" size={2}>
          {record.deadline_adjusted_days < 0 && (
            <span style={{ fontSize: 12, color: "#fa541c" }}>
              截止缩短 {Math.abs(record.deadline_adjusted_days)} 天
            </span>
          )}
          {record.review_signoff_required ? (
            <span style={{ fontSize: 12, color: "#f5222d" }}>需双人会签</span>
          ) : (
            <span style={{ fontSize: 12, color: "#52c41a" }}>常规流程</span>
          )}
        </Space>
      ),
    },
    {
      title: "会签进度",
      key: "signoff_progress",
      width: 130,
      render: (_, record) => {
        if (!record.review_signoff_required) {
          return <span style={{ color: "#999" }}>不需要</span>;
        }
        let signed = 0;
        if (record.reviewer1_id) signed++;
        if (record.reviewer2_id) signed++;
        return (
          <Space direction="vertical" size={4} style={{ width: "100%" }}>
            <span style={{ fontSize: 12 }}>{signed}/2 人已签审</span>
            <Progress
              percent={(signed / 2) * 100}
              size="small"
              showInfo={false}
              status={
                signed === 2 ? "success" : signed === 1 ? "active" : "exception"
              }
            />
          </Space>
        );
      },
    },
    {
      title: "操作",
      key: "action",
      width: 100,
      fixed: "right",
      render: (_, record) => (
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={() => {
            setCurrentTask(record);
            setDetailDrawerVisible(true);
          }}
        >
          查看
        </Button>
      ),
    },
  ];

  const canSubmitRowCheck = (record) =>
    record.status === "pending" || record.status === "rejected";

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => {
      setSelectedRowKeys(keys);
    },
    getCheckboxProps: (record) => ({
      disabled: !canSubmitRowCheck(record),
    }),
  };

  const selectedSubmitTasks = tasks.filter((t) =>
    selectedRowKeys.includes(t.id),
  );

  const handleBatchSubmit = async () => {
    try {
      const values = await form.validateFields();
      setBatchSubmitting(true);

      const result = await batchSubmitTasks({
        task_ids: selectedRowKeys,
        rectification_desc: values.rectification_desc,
        evidence: values.evidence,
      });

      message.success(
        `成功提交 ${result.submitted_count} 个任务${
          result.skipped_count > 0
            ? `，跳过 ${result.skipped_count} 个状态不匹配的任务`
            : ""
        }`,
      );
      setBatchModalVisible(false);
      form.resetFields();
      loadTodos();
    } catch (err) {
      console.error("批量提交失败", err);
      message.error(err.response?.data?.error || "批量提交失败");
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handleTableChange = (pag) => {
    setPagination((prev) => ({
      ...prev,
      current: pag.current,
      pageSize: pag.pageSize,
    }));
  };

  const tabItems = [
    { key: "", label: "全部" },
    {
      key: "pending",
      label: (
        <Space>
          待整改
          {stats.pending_tasks > 0 && (
            <Badge
              count={stats.pending_tasks}
              style={{ backgroundColor: "#faad14" }}
            />
          )}
        </Space>
      ),
    },
    {
      key: "submitted",
      label: (
        <Space>
          待复查
          {stats.submitted_tasks > 0 && (
            <Badge count={stats.submitted_tasks} color="#1890ff" />
          )}
        </Space>
      ),
    },
    {
      key: "passed",
      label: (
        <Space>
          已通过
          {stats.passed_tasks > 0 && (
            <Badge count={stats.passed_tasks} color="#52c41a" />
          )}
        </Space>
      ),
    },
    {
      key: "rejected",
      label: (
        <Space>
          已打回
          {stats.rejected_tasks > 0 && (
            <Badge count={stats.rejected_tasks} color="#f5222d" />
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
        }}
      >
        <h2 style={{ margin: 0 }}>厂商对接人工作台</h2>
        <Space>
          <span style={{ color: "#666" }}>切换对接人：</span>
          <Select
            value={currentUserId}
            onChange={(val) => {
              setCurrentUserId(val);
              setPagination((prev) => ({ ...prev, current: 1 }));
            }}
            style={{ width: 260 }}
          >
            {vendorUsers.map((u) => (
              <Option key={u.id} value={u.id}>
                {u.name}（{u.company}）
              </Option>
            ))}
          </Select>
        </Space>
      </div>

      {userInfo && (
        <Card style={{ marginBottom: 16 }}>
          <Row gutter={16} align="middle">
            <Col span={6}>
              <Space size={12}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #1890ff, #36cfc9)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "white",
                    fontSize: 24,
                  }}
                >
                  {userInfo.name?.charAt(0) || <UserOutlined />}
                </div>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 600 }}>
                    {userInfo.name}
                  </div>
                  <div style={{ color: "#666", fontSize: 13 }}>
                    {userInfo.company} · 厂商对接人
                  </div>
                </div>
              </Space>
            </Col>
            <Col span={18}>
              <Row gutter={16}>
                <Col span={5}>
                  <Card size="small">
                    <Statistic
                      title="任务总数"
                      value={stats.total_tasks || 0}
                      prefix={<ClockCircleOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={5}>
                  <Card size="small">
                    <Statistic
                      title="待整改"
                      value={stats.pending_tasks || 0}
                      valueStyle={{ color: "#faad14" }}
                      prefix={<ExclamationCircleOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={5}>
                  <Card size="small">
                    <Statistic
                      title="待复查"
                      value={stats.submitted_tasks || 0}
                      valueStyle={{ color: "#1890ff" }}
                      prefix={<SendOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={5}>
                  <Card size="small">
                    <Statistic
                      title="已通过"
                      value={stats.passed_tasks || 0}
                      valueStyle={{ color: "#52c41a" }}
                      prefix={<CheckCircleOutlined />}
                    />
                  </Card>
                </Col>
                <Col span={4}>
                  <Card size="small">
                    <Statistic
                      title="已超期"
                      value={stats.overdue_tasks || 0}
                      valueStyle={{ color: "#f5222d" }}
                      prefix={<CloseCircleOutlined />}
                    />
                  </Card>
                </Col>
              </Row>
            </Col>
          </Row>
        </Card>
      )}

      {stats.overdue_tasks > 0 && status !== "passed" && (
        <Alert
          message={`您有 ${stats.overdue_tasks} 个任务已超期，请尽快处理！`}
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          action={
            <Button
              size="small"
              type="primary"
              danger
              onClick={() => setStatus("pending")}
            >
              立即处理
            </Button>
          }
        />
      )}

      <Card>
        <div
          style={{
            marginBottom: 16,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <Tabs
            activeKey={status || ""}
            onChange={(key) => {
              setStatus(key);
              setPagination((prev) => ({ ...prev, current: 1 }));
            }}
            items={tabItems}
          />
          <Space style={{ alignSelf: "center" }}>
            <Button
              onClick={() => setSelectedRowKeys([])}
              disabled={selectedRowKeys.length === 0}
            >
              清空选择
            </Button>
            <Button
              type="primary"
              icon={<SendOutlined />}
              disabled={selectedRowKeys.length === 0}
              onClick={() => setBatchModalVisible(true)}
            >
              批量提交整改（{selectedRowKeys.length}）
            </Button>
          </Space>
        </div>

        <Alert
          message="提示：仅待整改和已打回状态的任务可批量提交整改反馈"
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />

        <Table
          loading={loading}
          dataSource={tasks}
          columns={columns}
          rowKey="id"
          rowSelection={rowSelection}
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 个任务`,
          }}
          onChange={handleTableChange}
          scroll={{ x: 1700 }}
        />
      </Card>

      <Modal
        title={`批量提交整改反馈（${selectedRowKeys.length} 个任务）`}
        open={batchModalVisible}
        onOk={handleBatchSubmit}
        onCancel={() => {
          setBatchModalVisible(false);
          form.resetFields();
        }}
        confirmLoading={batchSubmitting}
        width={640}
        okText="确认批量提交"
        cancelText="取消"
      >
        {selectedSubmitTasks.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ color: "#666", marginBottom: 8 }}>
              将提交以下任务：
            </div>
            <div
              style={{
                maxHeight: 150,
                overflowY: "auto",
                border: "1px solid #f0f0f0",
                borderRadius: 4,
                padding: 8,
              }}
            >
              {selectedSubmitTasks.map((t) => (
                <div
                  key={t.id}
                  style={{
                    padding: "6px 8px",
                    borderBottom: "1px solid #f5f5f5",
                    fontSize: 13,
                  }}
                >
                  <Space>
                    <CheckCircleOutlined style={{ color: "#52c41a" }} />
                    <span style={{ fontWeight: 500 }}>{t.title}</span>
                    <Tag color="default">{t.app_name}</Tag>
                    <Tag color={getStatusColor(t.status)}>
                      {getStatusText(t.status)}
                    </Tag>
                  </Space>
                </div>
              ))}
            </div>
          </div>
        )}

        <Form form={form} layout="vertical">
          <Form.Item
            label="统一整改说明"
            name="rectification_desc"
            rules={[{ required: true, message: "请输入整改说明" }]}
            extra="此说明将作为所有选中任务的整改反馈内容"
          >
            <TextArea
              rows={5}
              placeholder="请详细描述针对以上任务的整改措施，如：已移除违规功能、已优化隐私政策、已清理违规内容等..."
            />
          </Form.Item>
          <Form.Item label="佐证材料（URL/链接，可选）" name="evidence">
            <TextArea
              rows={2}
              placeholder="整改前后对比图链接、版本更新说明、审核报告等材料的URL地址"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title="任务详情"
        placement="right"
        width={560}
        open={detailDrawerVisible}
        onClose={() => setDetailDrawerVisible(false)}
      >
        {currentTask && (
          <div>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="任务名称">
                {currentTask.title}
              </Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={getStatusColor(currentTask.status)}>
                  {getStatusText(currentTask.status)}
                </Tag>
                {currentTask.is_overdue && <Tag color="red">已超期</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="应用">
                {currentTask.app_name}（{currentTask.package_name}）
              </Descriptions.Item>
              <Descriptions.Item label="所属厂商">
                {currentTask.vendor}
              </Descriptions.Item>
              <Descriptions.Item label="违规类型">
                {currentTask.violation_type || "-"}
                {currentTask.violation_severity && (
                  <Tag
                    style={{ marginLeft: 8 }}
                    color={getSeverityColor(currentTask.violation_severity)}
                  >
                    {getSeverityText(currentTask.violation_severity)}
                  </Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="派发人">
                {currentTask.assigner_name}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {dayjs(currentTask.created_at).format("YYYY-MM-DD HH:mm:ss")}
              </Descriptions.Item>
              <Descriptions.Item label="截止时间">
                <span
                  style={{
                    color: currentTask.is_overdue ? "#f5222d" : "inherit",
                    fontWeight: currentTask.is_overdue ? 600 : 400,
                  }}
                >
                  {dayjs(currentTask.deadline).format("YYYY-MM-DD HH:mm:ss")}
                </span>
                {currentTask.deadline_adjusted_days < 0 && (
                  <Tag color="orange" style={{ marginLeft: 8 }}>
                    <ClockCircleOutlined style={{ marginRight: 4 }} />
                    已缩短{Math.abs(currentTask.deadline_adjusted_days)}天
                  </Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="创建时信用档位">
                {currentTask.credit_level_when_created ? (
                  <Tag
                    color={
                      currentTask.credit_level_when_created === "green"
                        ? "success"
                        : currentTask.credit_level_when_created === "yellow"
                          ? "warning"
                          : "error"
                    }
                  >
                    <TrophyOutlined style={{ marginRight: 4 }} />
                    {currentTask.credit_level_when_created === "green"
                      ? "绿牌"
                      : currentTask.credit_level_when_created === "yellow"
                        ? "黄牌"
                        : "红牌"}
                  </Tag>
                ) : (
                  "-"
                )}
              </Descriptions.Item>
              <Descriptions.Item label="复查管控">
                {currentTask.review_signoff_required ? (
                  <Tag color="red">
                    <CheckCircleOutlined style={{ marginRight: 4 }} />
                    双人会签
                  </Tag>
                ) : (
                  <Tag color="green">单人复查</Tag>
                )}
              </Descriptions.Item>
            </Descriptions>

            {currentTask.review_signoff_required && (
              <>
                <Divider orientation="left" style={{ marginTop: 24 }}>
                  会签复查进度
                </Divider>
                <div
                  style={{
                    padding: "12px 16px",
                    background: "#fafafa",
                    borderRadius: 6,
                  }}
                >
                  <Space
                    direction="vertical"
                    size={8}
                    style={{ width: "100%" }}
                  >
                    <Progress
                      percent={
                        ((currentTask.reviewer1_id ? 1 : 0) +
                          (currentTask.reviewer2_id ? 1 : 0)) *
                        50
                      }
                      size="small"
                      status={
                        currentTask.reviewer1_id && currentTask.reviewer2_id
                          ? "success"
                          : currentTask.reviewer1_id
                            ? "active"
                            : "exception"
                      }
                    />
                    <Space size="large">
                      <Space>
                        <Badge
                          status={
                            currentTask.reviewer1_id ? "success" : "default"
                          }
                          text={
                            <span style={{ fontSize: 13 }}>第一位复查人：</span>
                          }
                        />
                        <span>
                          {currentTask.reviewer1_name || (
                            <span style={{ color: "#999" }}>等待签审</span>
                          )}
                        </span>
                      </Space>
                      <Space>
                        <Badge
                          status={
                            currentTask.reviewer2_id ? "success" : "default"
                          }
                          text={
                            <span style={{ fontSize: 13 }}>第二位复查人：</span>
                          }
                        />
                        <span>
                          {currentTask.reviewer2_name || (
                            <span style={{ color: "#999" }}>等待签审</span>
                          )}
                        </span>
                      </Space>
                    </Space>
                    {currentTask.reviewer1_comment && (
                      <div style={{ fontSize: 13, color: "#666" }}>
                        <span style={{ fontWeight: 500 }}>第一位意见：</span>
                        {currentTask.reviewer1_comment}
                        {currentTask.reviewer1_at && (
                          <span style={{ color: "#999", marginLeft: 8 }}>
                            （
                            {dayjs(currentTask.reviewer1_at).format(
                              "YYYY-MM-DD HH:mm",
                            )}
                            ）
                          </span>
                        )}
                      </div>
                    )}
                    {currentTask.reviewer2_comment && (
                      <div style={{ fontSize: 13, color: "#666" }}>
                        <span style={{ fontWeight: 500 }}>第二位意见：</span>
                        {currentTask.reviewer2_comment}
                        {currentTask.reviewer2_at && (
                          <span style={{ color: "#999", marginLeft: 8 }}>
                            （
                            {dayjs(currentTask.reviewer2_at).format(
                              "YYYY-MM-DD HH:mm",
                            )}
                            ）
                          </span>
                        )}
                      </div>
                    )}
                  </Space>
                </div>
              </>
            )}

            <Divider orientation="left" style={{ marginTop: 24 }}>
              整改要求项（共 {currentTask.items?.length || 0} 项）
            </Divider>
            <List
              size="small"
              bordered
              dataSource={currentTask.items || []}
              renderItem={(item, idx) => (
                <List.Item>
                  <Space>
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: "50%",
                        background: "#1890ff",
                        color: "white",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </Space>
                </List.Item>
              )}
            />

            {(currentTask.rectification_desc || currentTask.submitted_at) && (
              <>
                <Divider orientation="left" style={{ marginTop: 24 }}>
                  整改反馈
                </Divider>
                <Descriptions column={1} bordered size="small">
                  <Descriptions.Item label="提交时间">
                    {currentTask.submitted_at
                      ? dayjs(currentTask.submitted_at).format(
                          "YYYY-MM-DD HH:mm:ss",
                        )
                      : "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label="整改说明">
                    <div style={{ whiteSpace: "pre-wrap" }}>
                      {currentTask.rectification_desc || "-"}
                    </div>
                  </Descriptions.Item>
                  <Descriptions.Item label="佐证材料">
                    {currentTask.evidence || "-"}
                  </Descriptions.Item>
                </Descriptions>
              </>
            )}

            {currentTask.review_comment && (
              <>
                <Divider orientation="left" style={{ marginTop: 24 }}>
                  复查结果
                </Divider>
                <Descriptions column={1} bordered size="small">
                  <Descriptions.Item label="复查结果">
                    <Tag
                      color={currentTask.status === "passed" ? "green" : "red"}
                    >
                      {currentTask.status === "passed" ? "已通过" : "已打回"}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="复查人">
                    {currentTask.reviewer_name || "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label="复查时间">
                    {currentTask.reviewed_at
                      ? dayjs(currentTask.reviewed_at).format(
                          "YYYY-MM-DD HH:mm:ss",
                        )
                      : "-"}
                  </Descriptions.Item>
                  <Descriptions.Item label="复查意见">
                    <div style={{ whiteSpace: "pre-wrap" }}>
                      {currentTask.review_comment || "-"}
                    </div>
                  </Descriptions.Item>
                </Descriptions>
              </>
            )}

            <div style={{ marginTop: 24 }}>
              {canSubmitRowCheck(currentTask) && (
                <Button
                  type="primary"
                  block
                  icon={<SendOutlined />}
                  onClick={() => {
                    setSelectedRowKeys([currentTask.id]);
                    setDetailDrawerVisible(false);
                    setBatchModalVisible(true);
                  }}
                >
                  提交整改反馈
                </Button>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};

export default VendorWorkbench;
