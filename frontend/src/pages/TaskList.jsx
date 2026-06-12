import React, { useState, useEffect } from "react";
import {
  Table,
  Tag,
  Select,
  Button,
  Space,
  Card,
  Tabs,
  Tooltip,
  Progress,
} from "antd";
import { useSearchParams, useNavigate } from "react-router-dom";
import { getTasks, getUsers } from "../api";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  TrophyOutlined,
  UserOutlined,
} from "@ant-design/icons";

const { Option } = Select;
const { TabPane } = Tabs;

const TaskList = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0,
  });
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [assignee, setAssignee] = useState(undefined);
  const [vendorUsers, setVendorUsers] = useState([]);

  useEffect(() => {
    loadVendorUsers();
  }, []);

  useEffect(() => {
    loadTasks();
  }, [status, assignee, pagination.current, pagination.pageSize]);

  const loadVendorUsers = async () => {
    try {
      const users = await getUsers({ role: "vendor" });
      setVendorUsers(users);
    } catch (err) {
      console.error("加载用户列表失败", err);
    }
  };

  const loadTasks = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        pageSize: pagination.pageSize,
      };
      if (status) params.status = status;
      if (assignee) params.assignee_id = assignee;

      const data = await getTasks(params);
      setTasks(data.list || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
    } catch (err) {
      console.error("加载任务列表失败", err);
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

  const getLevelColor = (level) => {
    const colors = {
      green: "#52c41a",
      yellow: "#faad14",
      red: "#f5222d",
    };
    return colors[level] || "#999";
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

  const columns = [
    {
      title: "任务名称",
      dataIndex: "title",
      key: "title",
      width: 250,
      render: (text, record) => (
        <a onClick={() => navigate(`/apps/${record.app_id}`)}>{text}</a>
      ),
    },
    { title: "应用", dataIndex: "app_name", key: "app_name", width: 150 },
    { title: "厂商", dataIndex: "vendor", key: "vendor", width: 120 },
    {
      title: "创建时档位",
      dataIndex: "credit_level_when_created",
      key: "credit_level_when_created",
      width: 100,
      render: (val, record) => {
        if (!val) return "-";
        return (
          <Tag
            color={
              val === "green"
                ? "success"
                : val === "yellow"
                  ? "warning"
                  : "error"
            }
            style={{ margin: 0 }}
          >
            <TrophyOutlined style={{ marginRight: 4 }} />
            {getLevelLabel(val)}
          </Tag>
        );
      },
    },
    {
      title: "管控规则",
      key: "rules",
      width: 150,
      render: (_, record) => (
        <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
          {record.deadline_adjusted_days < 0 ? (
            <Tooltip
              title={`截止时间缩短 ${Math.abs(record.deadline_adjusted_days)} 天`}
            >
              <span style={{ color: "#f5222d" }}>
                <ClockCircleOutlined style={{ marginRight: 4 }} />
                截止缩短 {Math.abs(record.deadline_adjusted_days)}天
              </span>
            </Tooltip>
          ) : (
            <span style={{ color: "#52c41a" }}>
              <ClockCircleOutlined style={{ marginRight: 4 }} />
              常规截止
            </span>
          )}
          {record.review_signoff_required ? (
            <Tooltip title="需要双人会签通过">
              <span style={{ color: "#f5222d" }}>
                <CheckCircleOutlined style={{ marginRight: 4 }} />
                双人会签
              </span>
            </Tooltip>
          ) : (
            <span style={{ color: "#52c41a" }}>
              <CheckCircleOutlined style={{ marginRight: 4 }} />
              单人复查
            </span>
          )}
        </Space>
      ),
    },
    {
      title: "会签进度",
      key: "signoff",
      width: 140,
      render: (_, record) => {
        const progress = getSignoffProgress(record);
        if (!progress) return <span style={{ color: "#999" }}>无需会签</span>;
        return (
          <Space>
            <Progress
              percent={(progress.signed / progress.total) * 100}
              size="small"
              style={{ width: 60 }}
              showInfo={false}
            />
            <span>
              {progress.signed}/{progress.total} 人
            </span>
          </Space>
        );
      },
    },
    {
      title: "对接人",
      dataIndex: "assignee_name",
      key: "assignee_name",
      width: 100,
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (status, record) => {
        const progress = getSignoffProgress(record);
        return (
          <Space direction="vertical" size={0}>
            <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
            {progress && progress.signed === 1 && status === "submitted" && (
              <span style={{ fontSize: 11, color: "#faad14" }}>
                等待第二人会签
              </span>
            )}
          </Space>
        );
      },
    },
    { title: "截止时间", dataIndex: "deadline", key: "deadline", width: 180 },
    {
      title: "创建时间",
      dataIndex: "created_at",
      key: "created_at",
      width: 180,
    },
  ];

  const handleTableChange = (pag) => {
    setPagination((prev) => ({
      ...prev,
      current: pag.current,
      pageSize: pag.pageSize,
    }));
  };

  const handleStatusChange = (key) => {
    setStatus(key);
    setPagination((prev) => ({ ...prev, current: 1 }));
    if (key) {
      setSearchParams({ status: key });
    } else {
      setSearchParams({});
    }
  };

  const handleAssigneeChange = (value) => {
    setAssignee(value);
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const tabItems = [
    { key: "", label: "全部" },
    { key: "pending", label: "待整改" },
    { key: "submitted", label: "待复查" },
    { key: "passed", label: "已通过" },
    { key: "rejected", label: "已打回" },
  ];

  return (
    <div>
      <h2 style={{ marginBottom: 16 }}>整改任务</h2>

      <Card>
        <div style={{ marginBottom: 16 }}>
          <Space wrap>
            <Select
              placeholder="按对接人筛选"
              allowClear
              style={{ width: 200 }}
              onChange={handleAssigneeChange}
            >
              {vendorUsers.map((u) => (
                <Option key={u.id} value={u.id}>
                  {u.name}（{u.company}）
                </Option>
              ))}
            </Select>
            <Button onClick={() => navigate("/vendor-workbench")}>
              打开对接人工作台
            </Button>
            <Button type="primary" onClick={() => navigate("/tasks/batch")}>
              批量创建任务
            </Button>
          </Space>
        </div>

        <Tabs
          activeKey={status || ""}
          onChange={handleStatusChange}
          items={tabItems}
        />

        <Table
          loading={loading}
          dataSource={tasks}
          columns={columns}
          rowKey="id"
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 个任务`,
          }}
          onChange={handleTableChange}
          scroll={{ x: 1400 }}
        />
      </Card>
    </div>
  );
};

export default TaskList;
