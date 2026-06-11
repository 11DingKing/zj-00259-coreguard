import React, { useState, useEffect } from "react";
import { Row, Col, Card, Statistic, Table, Tag, Progress, Button } from "antd";
import {
  AppstoreOutlined,
  AlertOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { getStatsOverview, getTasks } from "../api";

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({});
  const [pendingTasks, setPendingTasks] = useState([]);
  const [submittedTasks, setSubmittedTasks] = useState([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const overview = await getStatsOverview();
      setStats(overview);

      const pendingRes = await getTasks({ status: "pending", pageSize: 5 });
      setPendingTasks(pendingRes.list || []);

      const submittedRes = await getTasks({ status: "submitted", pageSize: 5 });
      setSubmittedTasks(submittedRes.list || []);
    } catch (err) {
      console.error("加载数据失败", err);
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
    };
    return texts[status] || status;
  };

  const taskColumns = [
    {
      title: "任务名称",
      dataIndex: "title",
      key: "title",
      render: (text, record) => (
        <span
          style={{ cursor: "pointer" }}
          onClick={() => navigate(`/apps/${record.app_id}`)}
        >
          {text}
        </span>
      ),
    },
    { title: "应用", dataIndex: "app_name", key: "app_name" },
    { title: "对接人", dataIndex: "assignee_name", key: "assignee_name" },
    { title: "截止日期", dataIndex: "deadline", key: "deadline" },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      render: (status) => (
        <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
      ),
    },
  ];

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>工作台</h2>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="在架应用"
              value={stats.total_apps || 0}
              prefix={<AppstoreOutlined style={{ color: "#1890ff" }} />}
              valueStyle={{ color: "#1890ff" }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
              正常 {stats.normal_apps || 0} | 整改中{" "}
              {stats.rectifying_apps || 0}
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待整改任务"
              value={stats.pending_tasks || 0}
              prefix={<ClockCircleOutlined style={{ color: "#faad14" }} />}
              valueStyle={{ color: "#faad14" }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
              待复查 {stats.submitted_tasks || 0} 个
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待处理违规"
              value={stats.open_violations || 0}
              prefix={<AlertOutlined style={{ color: "#f5222d" }} />}
              valueStyle={{ color: "#f5222d" }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
              已整改 {stats.rectified_violations || 0} 条
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="复查通过率"
              value={stats.pass_rate || 0}
              suffix="%"
              prefix={<CheckCircleOutlined style={{ color: "#52c41a" }} />}
              valueStyle={{ color: "#52c41a" }}
            />
            <div style={{ marginTop: 8 }}>
              <Progress percent={stats.pass_rate || 0} size="small" />
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={12}>
          <Card
            title="待整改任务"
            extra={
              <Button
                type="link"
                onClick={() => navigate("/tasks?status=pending")}
              >
                查看更多 <ArrowRightOutlined />
              </Button>
            }
          >
            <Table
              dataSource={pendingTasks}
              columns={taskColumns}
              rowKey="id"
              pagination={false}
              size="small"
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card
            title="待复查任务"
            extra={
              <Button
                type="link"
                onClick={() => navigate("/tasks?status=submitted")}
              >
                查看更多 <ArrowRightOutlined />
              </Button>
            }
          >
            <Table
              dataSource={submittedTasks}
              columns={taskColumns}
              rowKey="id"
              pagination={false}
              size="small"
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Dashboard;
