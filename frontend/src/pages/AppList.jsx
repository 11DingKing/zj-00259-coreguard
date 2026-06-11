import React, { useState, useEffect } from "react";
import { Table, Tag, Input, Select, Button, Space, Card, Progress } from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { getApps, getAppVendors } from "../api";

const { Search } = Input;
const { Option } = Select;

const AppList = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [apps, setApps] = useState([]);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0,
  });
  const [vendors, setVendors] = useState([]);
  const [filters, setFilters] = useState({
    status: undefined,
    vendor: undefined,
    keyword: "",
  });

  useEffect(() => {
    loadVendors();
  }, []);

  useEffect(() => {
    loadApps();
  }, [filters, pagination.current, pagination.pageSize]);

  const loadVendors = async () => {
    try {
      const data = await getAppVendors();
      setVendors(data);
    } catch (err) {
      console.error("加载厂商列表失败", err);
    }
  };

  const loadApps = async () => {
    setLoading(true);
    try {
      const data = await getApps({
        page: pagination.current,
        pageSize: pagination.pageSize,
        ...filters,
      });
      setApps(data.list || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
    } catch (err) {
      console.error("加载应用列表失败", err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      normal: "green",
      rectifying: "gold",
      restricted: "orange",
      offline: "red",
    };
    return colors[status] || "default";
  };

  const getStatusText = (status) => {
    const texts = {
      normal: "正常",
      rectifying: "整改中",
      restricted: "限制推荐",
      offline: "暂时下架",
    };
    return texts[status] || status;
  };

  const getProgress = (record) => {
    if (!record.total_tasks) return 0;
    return Math.round(((record.passed_tasks || 0) / record.total_tasks) * 100);
  };

  const columns = [
    {
      title: "应用名称",
      dataIndex: "name",
      key: "name",
      width: 200,
      render: (text, record) => (
        <Space>
          <div
            className="app-icon"
            style={{ width: 40, height: 40, fontSize: 14, borderRadius: 8 }}
          >
            {text.charAt(0)}
          </div>
          <div>
            <div
              style={{ fontWeight: 500, cursor: "pointer", color: "#1890ff" }}
              onClick={() => navigate(`/apps/${record.id}`)}
            >
              {text}
            </div>
            <div style={{ fontSize: 12, color: "#999" }}>
              {record.package_name}
            </div>
          </div>
        </Space>
      ),
    },
    { title: "厂商", dataIndex: "vendor", key: "vendor", width: 120 },
    { title: "分类", dataIndex: "category", key: "category", width: 100 },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (status) => (
        <Tag color={getStatusColor(status)}>{getStatusText(status)}</Tag>
      ),
    },
    {
      title: "违规记录",
      key: "violations",
      width: 100,
      render: (_, record) => (
        <span>
          <span style={{ color: "#f5222d", fontWeight: 500 }}>
            {record.open_violations || 0}
          </span>
          <span style={{ color: "#999" }}>/{record.total_violations || 0}</span>
        </span>
      ),
    },
    {
      title: "整改任务",
      key: "tasks",
      width: 120,
      render: (_, record) => (
        <span>
          待处理{" "}
          <span style={{ color: "#faad14", fontWeight: 500 }}>
            {(record.pending_tasks || 0) + (record.rejected_tasks || 0)}
          </span>{" "}
          个
        </span>
      ),
    },
    {
      title: "整改进度",
      key: "progress",
      width: 180,
      render: (_, record) => (
        <Progress percent={getProgress(record)} size="small" />
      ),
    },
    {
      title: "版本",
      dataIndex: "version",
      key: "version",
      width: 80,
    },
  ];

  const handleTableChange = (pag) => {
    setPagination((prev) => ({
      ...prev,
      current: pag.current,
      pageSize: pag.pageSize,
    }));
  };

  const handleSearch = (value) => {
    setFilters((prev) => ({ ...prev, keyword: value }));
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const handleStatusChange = (value) => {
    setFilters((prev) => ({ ...prev, status: value }));
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const handleVendorChange = (value) => {
    setFilters((prev) => ({ ...prev, vendor: value }));
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Search
            placeholder="搜索应用名称或包名"
            allowClear
            enterButton={<SearchOutlined />}
            size="middle"
            style={{ width: 300 }}
            onSearch={handleSearch}
          />
          <Select
            placeholder="应用状态"
            allowClear
            style={{ width: 150 }}
            onChange={handleStatusChange}
          >
            <Option value="normal">正常</Option>
            <Option value="rectifying">整改中</Option>
            <Option value="restricted">限制推荐</Option>
            <Option value="offline">暂时下架</Option>
          </Select>
          <Select
            placeholder="厂商"
            allowClear
            style={{ width: 150 }}
            onChange={handleVendorChange}
          >
            {vendors.map((v) => (
              <Option key={v} value={v}>
                {v}
              </Option>
            ))}
          </Select>
          <Button type="primary" icon={<PlusOutlined />}>
            新增应用
          </Button>
        </Space>
      </Card>

      <Card>
        <Table
          loading={loading}
          dataSource={apps}
          columns={columns}
          rowKey="id"
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 个应用`,
          }}
          onChange={handleTableChange}
        />
      </Card>
    </div>
  );
};

export default AppList;
