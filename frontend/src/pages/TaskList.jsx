import React, { useState, useEffect } from "react";
import { Table, Tag, Select, Button, Space, Card, Tabs } from "antd";
import { useSearchParams, useNavigate } from "react-router-dom";
import { getTasks, getUsers } from "../api";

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
      render: (status) => (
        <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
      ),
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
            <Button type="primary" onClick={() => navigate("/apps")}>
              去应用列表创建任务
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
        />
      </Card>
    </div>
  );
};

export default TaskList;
