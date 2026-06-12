import React, { useState, useEffect } from "react";
import {
  Card,
  Button,
  Space,
  Tag,
  Progress,
  Descriptions,
  Timeline,
  Table,
  Tabs,
  Statistic,
  Row,
  Col,
  Alert,
} from "antd";
import {
  ArrowLeftOutlined,
  RiseOutlined,
  FallOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  InfoCircleOutlined,
  TrophyOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { getCreditDetail } from "../api";

const { TabPane } = Tabs;

const CreditDetail = () => {
  const { vendor } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [creditInfo, setCreditInfo] = useState(null);

  useEffect(() => {
    loadCreditDetail();
  }, [vendor]);

  const loadCreditDetail = async () => {
    setLoading(true);
    try {
      const data = await getCreditDetail(vendor);
      setCreditInfo(data);
    } catch (err) {
      console.error("加载厂商信用详情失败", err);
    } finally {
      setLoading(false);
    }
  };

  const getLevelColor = (level) => {
    const colors = {
      green: "#52c41a",
      yellow: "#faad14",
      red: "#f5222d",
    };
    return colors[level] || "#999";
  };

  const getLevelBgColor = (level) => {
    const colors = {
      green: "#f6ffed",
      yellow: "#fffbe6",
      red: "#fff1f0",
    };
    return colors[level] || "#fafafa";
  };

  const getChangeTypeText = (type) => {
    const texts = {
      init: "初始分",
      pass_on_time: "按期复查通过",
      pass_late: "逾期但复查通过",
      rejected: "整改被打回",
      overdue: "逾期未完成",
      restricted: "应用被限制推荐",
      offline: "应用被暂时下架",
      manual: "手动调整",
    };
    return texts[type] || type;
  };

  const getChangeTypeColor = (type) => {
    if (type === "init") return "#999";
    if (type.startsWith("pass")) return "#52c41a";
    return "#f5222d";
  };

  const getChangeIcon = (type) => {
    if (type === "init") return <InfoCircleOutlined />;
    if (type.startsWith("pass")) return <RiseOutlined style={{ color: "#52c41a" }} />;
    return <FallOutlined style={{ color: "#f5222d" }} />;
  };

  const getTaskStatusColor = (status) => {
    const colors = {
      pending: "default",
      submitted: "blue",
      passed: "green",
      rejected: "red",
    };
    return colors[status] || "default";
  };

  const getTaskStatusText = (status) => {
    const texts = {
      pending: "待整改",
      submitted: "待复查",
      passed: "已通过",
      rejected: "已打回",
    };
    return texts[status] || status;
  };

  const logColumns = [
    {
      title: "时间",
      dataIndex: "created_at",
      key: "created_at",
      width: 180,
      render: (val) => dayjs(val).format("YYYY-MM-DD HH:mm:ss"),
    },
    {
      title: "变动类型",
      dataIndex: "change_type",
      key: "change_type",
      width: 140,
      render: (val) => (
        <Tag color={getChangeTypeColor(val)} style={{ borderRadius: 4 }}>
          {getChangeTypeText(val)}
        </Tag>
      ),
    },
    {
      title: "分数变动",
      key: "change",
      width: 120,
      render: (_, record) => {
        if (record.score_change === 0) {
          return <span style={{ color: "#999" }}>初始化</span>;
        }
        return (
          <span
            style={{
              fontWeight: 600,
              color: record.score_change > 0 ? "#52c41a" : "#f5222d",
            }}
          >
            {record.score_change > 0 ? "+" : ""}
            {record.score_change}
          </span>
        );
      },
    },
    {
      title: "变动前",
      dataIndex: "score_before",
      key: "score_before",
      width: 100,
      align: "center",
      render: (val) => <span style={{ color: "#999" }}>{val}</span>,
    },
    {
      title: "变动后",
      dataIndex: "score_after",
      key: "score_after",
      width: 100,
      align: "center",
      render: (val) => <span style={{ fontWeight: 600 }}>{val}</span>,
    },
    {
      title: "关联任务",
      dataIndex: "task_id",
      key: "task_id",
      width: 100,
      render: (val) => (val ? `#${val}` : "-"),
    },
    {
      title: "说明",
      dataIndex: "description",
      key: "description",
      render: (val) => val || "-",
    },
  ];

  const taskColumns = [
    {
      title: "任务ID",
      dataIndex: "id",
      key: "id",
      width: 80,
      render: (val) => `#${val}`,
    },
    {
      title: "任务标题",
      dataIndex: "title",
      key: "title",
      width: 200,
    },
    {
      title: "应用",
      dataIndex: "app_name",
      key: "app_name",
      width: 150,
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (val) => (
        <Tag color={getTaskStatusColor(val)}>{getTaskStatusText(val)}</Tag>
      ),
    },
    {
      title: "创建时档位",
      dataIndex: "credit_level_when_created",
      key: "credit_level_when_created",
      width: 100,
      render: (val) => {
        if (!val) return "-";
        const labels = { green: "绿牌", yellow: "黄牌", red: "红牌" };
        return (
          <Tag color={val === "green" ? "success" : val === "yellow" ? "warning" : "error"}>
            {labels[val]}
          </Tag>
        );
      },
    },
    {
      title: "管控规则",
      key: "rules",
      width: 180,
      render: (_, record) => (
        <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
          <div>
            {record.deadline_adjusted_days < 0 ? (
              <span style={{ color: "#f5222d" }}>
                截止缩短 {Math.abs(record.deadline_adjusted_days)} 天
              </span>
            ) : (
              <span style={{ color: "#52c41a" }}>常规截止时间</span>
            )}
          </div>
          <div>
            {record.review_signoff_required ? (
              <span style={{ color: "#f5222d" }}>双人会签复查</span>
            ) : (
              <span style={{ color: "#52c41a" }}>单人复查</span>
            )}
          </div>
        </Space>
      ),
    },
    {
      title: "截止时间",
      dataIndex: "deadline",
      key: "deadline",
      width: 160,
      render: (val, record) => {
        const isOverdue =
          record.status !== "passed" && dayjs(val).isBefore(dayjs());
        return (
          <span style={{ color: isOverdue ? "#f5222d" : "#666" }}>
            {dayjs(val).format("YYYY-MM-DD HH:mm")}
            {isOverdue && " (已逾期)"}
          </span>
        );
      },
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      key: "created_at",
      width: 160,
      render: (val) => dayjs(val).format("YYYY-MM-DD HH:mm"),
    },
  ];

  if (!creditInfo) {
    return <div style={{ padding: 24 }}>加载中...</div>;
  }

  const rules = creditInfo.control_rules || {};
  const logs = creditInfo.logs || [];
  const recentTasks = creditInfo.recent_tasks || [];

  return (
    <div>
      <Space style={{ marginBottom: 24 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/credit")}>
          返回排行榜
        </Button>
        <h2 style={{ margin: 0 }}>{vendor} - 信用档案</h2>
        <Tag
          color={
            creditInfo.level === "green"
              ? "success"
              : creditInfo.level === "yellow"
                ? "warning"
                : "error"
          }
          style={{ fontSize: 16, padding: "4px 16px", borderRadius: 4 }}
        >
          {creditInfo.level_label}
        </Tag>
      </Space>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card
            style={{
              background: getLevelBgColor(creditInfo.level),
              borderColor: getLevelColor(creditInfo.level),
            }}
          >
            <Statistic
              title="当前信用分"
              value={creditInfo.score}
              valueStyle={{ color: getLevelColor(creditInfo.level) }}
              prefix={<TrophyOutlined />}
              suffix="/ 100"
            />
            <div style={{ marginTop: 16 }}>
              <Progress
                percent={creditInfo.score}
                strokeColor={getLevelColor(creditInfo.level)}
                size="large"
              />
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: "#666" }}>
              档位：{creditInfo.level_label} | 分数范围：
              {rules.min}-{rules.max} 分
            </div>
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="关联任务数"
              value={recentTasks.length}
              prefix={<ClockCircleOutlined style={{ color: "#1890ff" }} />}
            />
            <div style={{ marginTop: 16 }}>
              <Space direction="vertical" size={4} style={{ width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#999" }}>已通过</span>
                  <span style={{ color: "#52c41a", fontWeight: 500 }}>
                    {recentTasks.filter((t) => t.status === "passed").length}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#999" }}>待处理</span>
                  <span style={{ color: "#faad14", fontWeight: 500 }}>
                    {
                      recentTasks.filter(
                        (t) =>
                          t.status === "pending" || t.status === "rejected",
                      ).length
                    }
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#999" }}>待复查</span>
                  <span style={{ color: "#1890ff", fontWeight: 500 }}>
                    {recentTasks.filter((t) => t.status === "submitted").length}
                  </span>
                </div>
              </Space>
            </div>
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <div style={{ fontWeight: 500, marginBottom: 12 }}>当前管控规则</div>
            {rules.deadlineShortenDays > 0 || rules.signoffRequired ? (
              <Alert
                message="该厂商处于管控加强状态"
                description={
                  <Space direction="vertical" size={4} style={{ width: "100%" }}>
                    <div>
                      <ClockCircleOutlined style={{ color: "#faad14" }} />{" "}
                      整改截止时间缩短{" "}
                      <span style={{ color: "#f5222d", fontWeight: 500 }}>
                        {rules.deadlineShortenDays} 天
                      </span>
                    </div>
                    <div>
                      {rules.signoffRequired ? (
                        <>
                          <CheckCircleOutlined style={{ color: "#f5222d" }} />{" "}
                          复查需
                          <span style={{ color: "#f5222d", fontWeight: 500 }}>
                            {" "}
                            双人会签
                          </span>{" "}
                          通过
                        </>
                      ) : (
                        <>
                          <CheckCircleOutlined style={{ color: "#52c41a" }} />{" "}
                          单人复查即可通过
                        </>
                      )}
                    </div>
                  </Space>
                }
                type="warning"
                showIcon
              />
            ) : (
              <Alert
                message="该厂商信用良好，享受常规管控"
                description={
                  <Space direction="vertical" size={4}>
                    <div>
                      <CheckCircleOutlined style={{ color: "#52c41a" }} />{" "}
                      整改截止时间按常规设置
                    </div>
                    <div>
                      <CheckCircleOutlined style={{ color: "#52c41a" }} />{" "}
                      复查单人即可通过
                    </div>
                  </Space>
                }
                type="success"
                showIcon
              />
            )}
          </Card>
        </Col>
      </Row>

      <Card>
        <Tabs defaultActiveKey="timeline">
          <TabPane
            tab={
              <Space>
                <ClockCircleOutlined />
                信用分变动时间线
              </Space>
            }
            key="timeline"
          >
            <div style={{ padding: "16px 0" }}>
              <Timeline
                mode="left"
                items={logs.map((log) => ({
                  color:
                    log.score_change > 0
                      ? "green"
                      : log.score_change < 0
                        ? "red"
                        : "gray",
                  dot: getChangeIcon(log.change_type),
                  label: dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss"),
                  children: (
                    <Card size="small" style={{ marginBottom: 8 }}>
                      <Space wrap>
                        <Tag
                          color={getChangeTypeColor(log.change_type)}
                          style={{ borderRadius: 4 }}
                        >
                          {getChangeTypeText(log.change_type)}
                        </Tag>
                        <span>
                          分数：
                          <span style={{ color: "#999" }}>{log.score_before}</span>
                          <span style={{ margin: "0 8px" }}>→</span>
                          <span style={{ fontWeight: 600 }}>{log.score_after}</span>
                          <span
                            style={{
                              marginLeft: 8,
                              fontWeight: 600,
                              color:
                                log.score_change > 0 ? "#52c41a" : "#f5222d",
                            }}
                          >
                            ({log.score_change > 0 ? "+" : ""}
                            {log.score_change})
                          </span>
                        </span>
                        {log.task_id && (
                          <Tag>关联任务 #{log.task_id}</Tag>
                        )}
                      </Space>
                      <div style={{ marginTop: 8, color: "#666" }}>
                        {log.description}
                      </div>
                    </Card>
                  ),
                }))}
              />
            </div>
          </TabPane>
          <TabPane
            tab={
              <Space>
                <InfoCircleOutlined />
                信用分变动明细
              </Space>
            }
            key="logs"
          >
            <Table
              dataSource={logs}
              columns={logColumns}
              rowKey="id"
              pagination={{
                pageSize: 10,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 条记录`,
              }}
              size="middle"
            />
          </TabPane>
          <TabPane
            tab={
              <Space>
                <ClockCircleOutlined />
                历史整改任务
              </Space>
            }
            key="tasks"
          >
            <Table
              dataSource={recentTasks}
              columns={taskColumns}
              rowKey="id"
              pagination={{
                pageSize: 10,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 个任务`,
              }}
              size="middle"
            />
          </TabPane>
        </Tabs>
      </Card>
    </div>
  );
};

export default CreditDetail;
