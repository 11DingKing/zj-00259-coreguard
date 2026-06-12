import React, { useState, useEffect } from "react";
import {
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Progress,
  Tag,
  Tabs,
  Space,
  Alert,
} from "antd";
import {
  AppstoreOutlined,
  AlertOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  RiseOutlined,
  TeamOutlined,
  TrophyOutlined,
} from "@ant-design/icons";
import {
  getStatsOverview,
  getStatsByViolationType,
  getStatsByVendor,
  getStatsByAssignee,
  getCreditDistribution,
} from "../api";

const Stats = () => {
  const [overview, setOverview] = useState({});
  const [violationTypeData, setViolationTypeData] = useState([]);
  const [vendorData, setVendorData] = useState([]);
  const [assigneeData, setAssigneeData] = useState([]);
  const [creditDistribution, setCreditDistribution] = useState([]);
  const [creditTotal, setCreditTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const [overviewData, typeData, vendorStats, assigneeStats, creditData] =
        await Promise.all([
          getStatsOverview(),
          getStatsByViolationType(),
          getStatsByVendor(),
          getStatsByAssignee(),
          getCreditDistribution(),
        ]);
      setOverview(overviewData);
      setViolationTypeData(typeData || []);
      setVendorData(vendorStats || []);
      setAssigneeData(assigneeStats || []);
      setCreditDistribution(creditData?.distribution || []);
      setCreditTotal(creditData?.total || 0);
    } catch (err) {
      console.error("加载统计数据失败", err);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (count) => {
    if (count >= 5) return "red";
    if (count >= 3) return "orange";
    if (count >= 1) return "gold";
    return "green";
  };

  const violationColumns = [
    {
      title: "违规类型",
      dataIndex: "violation_type",
      key: "violation_type",
      width: 150,
    },
    {
      title: "总违规数",
      dataIndex: "total_count",
      key: "total_count",
      width: 100,
      render: (val) => <span style={{ fontWeight: 500 }}>{val}</span>,
    },
    {
      title: "已通过",
      dataIndex: "passed_count",
      key: "passed_count",
      width: 100,
      render: (val) => <span style={{ color: "#52c41a" }}>{val}</span>,
    },
    {
      title: "整改中",
      dataIndex: "active_count",
      key: "active_count",
      width: 100,
      render: (val) => <span style={{ color: "#faad14" }}>{val}</span>,
    },
    {
      title: "通过率",
      key: "pass_rate",
      render: (_, record) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Progress
            percent={record.pass_rate || 0}
            size="small"
            style={{ width: 120 }}
          />
          <span>{record.pass_rate || 0}%</span>
        </div>
      ),
    },
  ];

  const vendorColumns = [
    {
      title: "厂商",
      dataIndex: "vendor",
      key: "vendor",
      width: 150,
      render: (val) => <span style={{ fontWeight: 500 }}>{val}</span>,
    },
    {
      title: "应用数",
      dataIndex: "app_count",
      key: "app_count",
      width: 80,
    },
    {
      title: "总任务数",
      dataIndex: "total_tasks",
      key: "total_tasks",
      width: 100,
    },
    {
      title: "待整改",
      dataIndex: "pending_tasks",
      key: "pending_tasks",
      width: 80,
      render: (val) => <Tag color="default">{val}</Tag>,
    },
    {
      title: "待复查",
      dataIndex: "submitted_tasks",
      key: "submitted_tasks",
      width: 80,
      render: (val) => <Tag color="blue">{val}</Tag>,
    },
    {
      title: "已通过",
      dataIndex: "passed_tasks",
      key: "passed_tasks",
      width: 80,
      render: (val) => <Tag color="green">{val}</Tag>,
    },
    {
      title: "已打回",
      dataIndex: "rejected_tasks",
      key: "rejected_tasks",
      width: 80,
      render: (val) => <Tag color="red">{val}</Tag>,
    },
    {
      title: "通过率",
      key: "pass_rate",
      render: (_, record) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Progress
            percent={record.pass_rate || 0}
            size="small"
            status={
              record.pass_rate >= 80
                ? "success"
                : record.pass_rate >= 50
                  ? "normal"
                  : "exception"
            }
            style={{ width: 100 }}
          />
          <span>{record.pass_rate || 0}%</span>
        </div>
      ),
    },
  ];

  const assigneeColumns = [
    {
      title: "对接人",
      dataIndex: "assignee_name",
      key: "assignee_name",
      width: 120,
      render: (val, record) => (
        <Space>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #1890ff, #36cfc9)",
              color: "white",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {val?.charAt(0)}
          </div>
          <div>
            <div style={{ fontWeight: 500 }}>{val}</div>
            <div style={{ fontSize: 11, color: "#999" }}>{record.company}</div>
          </div>
        </Space>
      ),
    },
    {
      title: "总任务数",
      dataIndex: "total_tasks",
      key: "total_tasks",
      width: 90,
      render: (val) => <span style={{ fontWeight: 500 }}>{val}</span>,
    },
    {
      title: "待整改",
      dataIndex: "pending_tasks",
      key: "pending_tasks",
      width: 70,
      render: (val) => <Tag color="default">{val}</Tag>,
    },
    {
      title: "已打回",
      dataIndex: "rejected_tasks",
      key: "rejected_tasks",
      width: 70,
      render: (val) => <Tag color="red">{val}</Tag>,
    },
    {
      title: "已通过",
      dataIndex: "passed_tasks",
      key: "passed_tasks",
      width: 70,
      render: (val) => <Tag color="green">{val}</Tag>,
    },
    {
      title: "按时通过",
      dataIndex: "timely_passed_tasks",
      key: "timely_passed_tasks",
      width: 80,
      render: (val) => (
        <span style={{ color: "#52c41a", fontWeight: 500 }}>{val}</span>
      ),
    },
    {
      title: "已超期",
      dataIndex: "overdue_tasks",
      key: "overdue_tasks",
      width: 70,
      render: (val) => (
        <span
          style={{ color: val > 0 ? "#f5222d" : "#52c41a", fontWeight: 500 }}
        >
          {val}
        </span>
      ),
    },
    {
      title: "整改及时率",
      key: "timely_rate",
      width: 180,
      render: (_, record) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Progress
            percent={record.timely_rate || 0}
            size="small"
            status={
              record.timely_rate >= 90
                ? "success"
                : record.timely_rate >= 70
                  ? "normal"
                  : "exception"
            }
            style={{ width: 100 }}
          />
          <span
            style={{
              fontWeight: 600,
              color:
                record.timely_rate >= 90
                  ? "#52c41a"
                  : record.timely_rate >= 70
                    ? "#1890ff"
                    : "#f5222d",
            }}
          >
            {record.timely_rate || 0}%
          </span>
        </div>
      ),
    },
    {
      title: "整体通过率",
      key: "pass_rate",
      width: 150,
      render: (_, record) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Progress
            percent={record.pass_rate || 0}
            size="small"
            style={{ width: 80 }}
          />
          <span>{record.pass_rate || 0}%</span>
        </div>
      ),
    },
  ];

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>数据统计</h2>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="在架应用总数"
              value={overview.total_apps || 0}
              prefix={<AppstoreOutlined style={{ color: "#1890ff" }} />}
              valueStyle={{ color: "#1890ff" }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
              正常 {overview.normal_apps || 0} | 整改中{" "}
              {overview.rectifying_apps || 0}
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="违规记录总数"
              value={overview.total_violations || 0}
              prefix={<AlertOutlined style={{ color: "#f5222d" }} />}
              valueStyle={{ color: "#f5222d" }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
              未整改 {overview.open_violations || 0} | 已整改{" "}
              {overview.rectified_violations || 0}
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="整改任务总数"
              value={overview.total_tasks || 0}
              prefix={<ClockCircleOutlined style={{ color: "#faad14" }} />}
              valueStyle={{ color: "#faad14" }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
              待处理{" "}
              {(overview.pending_tasks || 0) + (overview.rejected_tasks || 0)}{" "}
              个
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="整体通过率"
              value={overview.pass_rate || 0}
              suffix="%"
              prefix={<RiseOutlined style={{ color: "#52c41a" }} />}
              valueStyle={{ color: "#52c41a" }}
            />
            <div style={{ marginTop: 8 }}>
              <Progress percent={overview.pass_rate || 0} size="small" />
            </div>
          </Card>
        </Col>
      </Row>

      <Card loading={loading}>
        <Tabs
          defaultActiveKey="violation"
          items={[
            {
              key: "violation",
              label: (
                <Space>
                  <AlertOutlined />
                  按违规类型统计
                </Space>
              ),
              children: (
                <Table
                  dataSource={violationTypeData}
                  columns={violationColumns}
                  rowKey="violation_type"
                  pagination={false}
                  size="middle"
                />
              ),
            },
            {
              key: "vendor",
              label: (
                <Space>
                  <AppstoreOutlined />
                  按厂商统计
                </Space>
              ),
              children: (
                <Table
                  dataSource={vendorData}
                  columns={vendorColumns}
                  rowKey="vendor"
                  pagination={false}
                  size="middle"
                />
              ),
            },
            {
              key: "assignee",
              label: (
                <Space>
                  <TeamOutlined />
                  按对接人统计（整改及时率）
                </Space>
              ),
              children: (
                <>
                  <Alert
                    message="整改及时率 = 按时通过的任务数 / (按时通过的任务数 + 已超期的任务数)"
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                  />
                  <Table
                    dataSource={assigneeData}
                    columns={assigneeColumns}
                    rowKey="assignee_id"
                    pagination={false}
                    size="middle"
                    scroll={{ x: 1000 }}
                  />
                </>
              ),
            },
            {
              key: "credit",
              label: (
                <Space>
                  <TrophyOutlined />
                  信用档位分布
                </Space>
              ),
              children: (
                <div>
                  <Row gutter={16} style={{ marginBottom: 24 }}>
                    {creditDistribution.map((item) => (
                      <Col span={8} key={item.level}>
                        <Card
                          style={{
                            background:
                              item.level === "green"
                                ? "#f6ffed"
                                : item.level === "yellow"
                                  ? "#fffbe6"
                                  : "#fff1f0",
                            borderColor:
                              item.level === "green"
                                ? "#52c41a"
                                : item.level === "yellow"
                                  ? "#faad14"
                                  : "#f5222d",
                          }}
                        >
                          <Statistic
                            title={
                              <Space>
                                <Tag
                                  color={
                                    item.level === "green"
                                      ? "success"
                                      : item.level === "yellow"
                                        ? "warning"
                                        : "error"
                                  }
                                >
                                  {item.level_label}
                                </Tag>
                                <span style={{ color: "#999", fontSize: 12 }}>
                                  {item.score_range} 分
                                </span>
                              </Space>
                            }
                            value={item.count}
                            valueStyle={{
                              color:
                                item.level === "green"
                                  ? "#52c41a"
                                  : item.level === "yellow"
                                    ? "#faad14"
                                    : "#f5222d",
                            }}
                            prefix={<TeamOutlined />}
                            suffix="个厂商"
                          />
                          <div
                            style={{
                              marginTop: 8,
                              fontSize: 12,
                              color: "#666",
                            }}
                          >
                            占比：
                            {creditTotal > 0
                              ? Math.round((item.count / creditTotal) * 100)
                              : 0}
                            % | 平均分：{item.avg_score} 分
                          </div>
                        </Card>
                      </Col>
                    ))}
                  </Row>
                  <Card size="small" style={{ marginBottom: 16 }}>
                    <Statistic
                      title="厂商总数"
                      value={creditTotal}
                      prefix={<TeamOutlined />}
                      suffix="个厂商"
                    />
                  </Card>
                  <Table
                    dataSource={creditDistribution}
                    columns={[
                      {
                        title: "档位",
                        dataIndex: "level_label",
                        key: "level_label",
                        render: (val, record) => (
                          <Tag
                            color={
                              record.level === "green"
                                ? "success"
                                : record.level === "yellow"
                                  ? "warning"
                                  : "error"
                            }
                          >
                            {val}
                          </Tag>
                        ),
                      },
                      {
                        title: "分数范围",
                        dataIndex: "score_range",
                        key: "score_range",
                      },
                      {
                        title: "厂商数",
                        dataIndex: "count",
                        key: "count",
                        render: (val) => (
                          <span style={{ fontWeight: 600 }}>{val}</span>
                        ),
                      },
                      {
                        title: "占比",
                        key: "percentage",
                        render: (_, record) => (
                          <span>
                            {creditTotal > 0
                              ? Math.round((record.count / creditTotal) * 100)
                              : 0}
                            %
                          </span>
                        ),
                      },
                      {
                        title: "平均分",
                        dataIndex: "avg_score",
                        key: "avg_score",
                      },
                      {
                        title: "最高分",
                        dataIndex: "max_score",
                        key: "max_score",
                      },
                      {
                        title: "最低分",
                        dataIndex: "min_score",
                        key: "min_score",
                      },
                    ]}
                    rowKey="level"
                    pagination={false}
                    size="middle"
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};

export default Stats;
