import React, { useState, useEffect } from "react";
import { Card, Row, Col, Statistic, Table, Progress, Tag } from "antd";
import {
  AppstoreOutlined,
  AlertOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  RiseOutlined,
} from "@ant-design/icons";
import {
  getStatsOverview,
  getStatsByViolationType,
  getStatsByVendor,
} from "../api";

const Stats = () => {
  const [overview, setOverview] = useState({});
  const [violationTypeData, setViolationTypeData] = useState([]);
  const [vendorData, setVendorData] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const [overviewData, typeData, vendorStats] = await Promise.all([
        getStatsOverview(),
        getStatsByViolationType(),
        getStatsByVendor(),
      ]);
      setOverview(overviewData);
      setViolationTypeData(typeData || []);
      setVendorData(vendorStats || []);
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

      <Row gutter={16}>
        <Col span={12}>
          <Card title="按违规类型统计" loading={loading}>
            <Table
              dataSource={violationTypeData}
              columns={violationColumns}
              rowKey="violation_type"
              pagination={false}
              size="small"
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="按厂商统计" loading={loading}>
            <Table
              dataSource={vendorData}
              columns={vendorColumns}
              rowKey="vendor"
              pagination={false}
              size="small"
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Stats;
