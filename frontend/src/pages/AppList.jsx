import React, { useState, useEffect } from "react";
import {
  Table,
  Tag,
  Input,
  Select,
  Button,
  Space,
  Card,
  Progress,
  Modal,
  Form,
  message,
} from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { getApps, getAppVendors, createApp } from "../api";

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
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [addForm] = Form.useForm();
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

  const handleAddApp = async () => {
    try {
      const values = await addForm.validateFields();
      await createApp(values);
      message.success("应用创建成功");
      setAddModalVisible(false);
      addForm.resetFields();
      loadApps();
    } catch (err) {
      if (err.errorFields) return;
      console.error("创建应用失败", err);
      message.error(err.response?.data?.error || "创建应用失败");
    }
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
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setAddModalVisible(true)}
          >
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

      <Modal
        title="新增应用"
        open={addModalVisible}
        onOk={handleAddApp}
        onCancel={() => {
          setAddModalVisible(false);
          addForm.resetFields();
        }}
        okText="创建"
        width={560}
      >
        <Form form={addForm} layout="vertical">
          <Form.Item
            name="name"
            label="应用名称"
            rules={[{ required: true, message: "请输入应用名称" }]}
          >
            <Input placeholder="请输入应用名称" />
          </Form.Item>
          <Form.Item
            name="package_name"
            label="包名"
            rules={[{ required: true, message: "请输入包名" }]}
          >
            <Input placeholder="例如：com.example.app" />
          </Form.Item>
          <Form.Item
            name="vendor"
            label="厂商"
            rules={[{ required: true, message: "请输入厂商名称" }]}
          >
            <Select placeholder="请选择或输入厂商" showSearch allowClear>
              {vendors.map((v) => (
                <Option key={v} value={v}>
                  {v}
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            name="category"
            label="分类"
            rules={[{ required: true, message: "请选择分类" }]}
          >
            <Select placeholder="请选择分类">
              <Option value="视频娱乐">视频娱乐</Option>
              <Option value="工具软件">工具软件</Option>
              <Option value="阅读教育">阅读教育</Option>
              <Option value="摄影图像">摄影图像</Option>
              <Option value="电商购物">电商购物</Option>
              <Option value="音频娱乐">音频娱乐</Option>
              <Option value="社交通讯">社交通讯</Option>
              <Option value="生活服务">生活服务</Option>
            </Select>
          </Form.Item>
          <Form.Item name="version" label="版本号">
            <Input placeholder="例如：1.0.0" />
          </Form.Item>
          <Form.Item name="description" label="应用描述">
            <Input.TextArea rows={3} placeholder="请输入应用描述" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default AppList;
