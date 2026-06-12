import React, { useState, useEffect } from "react";
import {
  Table,
  Tag,
  Input,
  Select,
  Button,
  Space,
  Card,
  Form,
  DatePicker,
  message,
  Divider,
  Row,
  Col,
  Checkbox,
  List,
  Alert,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  MinusCircleOutlined,
  CheckCircleOutlined,
  TrophyOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import {
  getApps,
  getAppVendors,
  getUsers,
  createBatchTasks,
  getVendorCreditLevel,
} from "../api";

const { Search } = Input;
const { Option } = Select;
const { TextArea } = Input;

const VIOLATION_TYPES = [
  { value: "隐私合规", label: "隐私合规" },
  { value: "内容违规", label: "内容违规" },
  { value: "广告违规", label: "广告违规" },
  { value: "版权问题", label: "版权问题" },
  { value: "欺诈行为", label: "欺诈行为" },
  { value: "权限滥用", label: "权限滥用" },
];

const BatchCreateTask = () => {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apps, setApps] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [vendorUsers, setVendorUsers] = useState([]);
  const [governanceUsers, setGovernanceUsers] = useState([]);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [filters, setFilters] = useState({
    status: undefined,
    vendor: undefined,
    keyword: "",
    violationType: undefined,
  });
  const [step, setStep] = useState(1);
  const [createdResult, setCreatedResult] = useState(null);
  const [vendorCreditMap, setVendorCreditMap] = useState({});

  useEffect(() => {
    loadVendors();
    loadUsers();
  }, []);

  useEffect(() => {
    loadApps();
  }, [filters]);

  const loadVendors = async () => {
    try {
      const data = await getAppVendors();
      setVendors(data);
    } catch (err) {
      console.error("加载厂商列表失败", err);
    }
  };

  const loadUsers = async () => {
    try {
      const [vendors, governances] = await Promise.all([
        getUsers({ role: "vendor" }),
        getUsers({ role: "governance" }),
      ]);
      setVendorUsers(vendors);
      setGovernanceUsers(governances);
      if (governances.length > 0) {
        form.setFieldsValue({ assigner_id: governances[0].id });
      }
    } catch (err) {
      console.error("加载用户列表失败", err);
    }
  };

  const loadApps = async () => {
    setLoading(true);
    try {
      const params = {
        page: 1,
        pageSize: 100,
      };
      if (filters.status) params.status = filters.status;
      if (filters.vendor) params.vendor = filters.vendor;
      if (filters.keyword) params.keyword = filters.keyword;

      const data = await getApps(params);
      setApps(data.list || []);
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

  const columns = [
    {
      title: "应用名称",
      dataIndex: "name",
      key: "name",
      width: 200,
      render: (text, record) => (
        <div>
          <div style={{ fontWeight: 500 }}>{text}</div>
          <div style={{ fontSize: 12, color: "#999" }}>{record.package_name}</div>
        </div>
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
      title: "未整改违规",
      dataIndex: "open_violations",
      key: "open_violations",
      width: 100,
      render: (val) => (
        <span style={{ color: val > 0 ? "#f5222d" : "#52c41a", fontWeight: 500 }}>
          {val || 0} 条
        </span>
      ),
    },
    {
      title: "待处理任务",
      key: "pending",
      width: 100,
      render: (_, record) => (
        <span style={{ color: "#faad14", fontWeight: 500 }}>
          {(record.pending_tasks || 0) + (record.rejected_tasks || 0)} 个
        </span>
      ),
    },
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: (newSelectedRowKeys) => {
      setSelectedRowKeys(newSelectedRowKeys);
    },
  };

  const handleViolationTypeChange = (value) => {
    setFilters((prev) => ({ ...prev, violationType: value }));
    if (value) {
      const labels = {
        "隐私合规": "隐私合规问题整改",
        "内容违规": "内容违规问题整改",
        "广告违规": "广告违规问题整改",
        "版权问题": "版权侵权问题整改",
        "欺诈行为": "欺诈行为问题整改",
        "权限滥用": "权限滥用问题整改",
      };
      form.setFieldsValue({
        title: labels[value] || `${value}问题整改`,
        violation_type: value,
      });
    }
  };

  const handleNextStep = async () => {
    if (selectedRowKeys.length === 0) {
      message.error("请至少选择一个应用");
      return;
    }
    try {
      await form.validateFields([
        "violation_type",
        "title",
        "items",
        "deadline",
        "assignee_id",
        "assigner_id",
      ]);

      const uniqueVendors = [...new Set(selectedApps.map((a) => a.vendor))];
      const creditPromises = uniqueVendors.map((v) => getVendorCreditLevel(v));
      const creditResults = await Promise.all(creditPromises);
      const creditMap = {};
      creditResults.forEach((c) => {
        creditMap[c.vendor] = c;
      });
      setVendorCreditMap(creditMap);

      setStep(2);
    } catch (err) {
      console.error("获取厂商信用信息失败", err);
      message.error("请完善任务信息");
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const result = await createBatchTasks({
        app_ids: selectedRowKeys,
        violation_type: values.violation_type,
        title: values.title,
        items: values.items.map((item) => item.content),
        deadline: values.deadline.format("YYYY-MM-DD HH:mm:ss"),
        assignee_id: values.assignee_id,
        assigner_id: values.assigner_id,
      });

      setCreatedResult(result);
      setStep(3);
      message.success(`成功创建 ${result.created_count} 个任务`);
    } catch (err) {
      console.error("批量创建任务失败", err);
      message.error(err.response?.data?.error || "批量创建任务失败");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedApps = apps.filter((a) => selectedRowKeys.includes(a.id));

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>批量创建整改任务</h2>

      {step === 1 && (
        <Row gutter={16}>
          <Col span={14}>
            <Card
              title={
                <Space>
                  <span>选择应用</span>
                  <Tag color="blue">已选 {selectedRowKeys.length} 个</Tag>
                </Space>
              }
              style={{ marginBottom: 16 }}
              extra={
                <Space>
                  <Button onClick={() => setSelectedRowKeys([])}>清空选择</Button>
                  {selectedRowKeys.length > 0 && (
                    <Button type="primary" onClick={handleNextStep}>
                      下一步：配置任务
                    </Button>
                  )}
                </Space>
              }
            >
              <Space wrap style={{ marginBottom: 16 }}>
                <Search
                  placeholder="搜索应用名称或包名"
                  allowClear
                  enterButton={<SearchOutlined />}
                  size="middle"
                  style={{ width: 280 }}
                  onSearch={(value) =>
                    setFilters((prev) => ({ ...prev, keyword: value }))
                  }
                />
                <Select
                  placeholder="应用状态"
                  allowClear
                  style={{ width: 140 }}
                  onChange={(value) =>
                    setFilters((prev) => ({ ...prev, status: value }))
                  }
                >
                  <Option value="normal">正常</Option>
                  <Option value="rectifying">整改中</Option>
                  <Option value="restricted">限制推荐</Option>
                  <Option value="offline">暂时下架</Option>
                </Select>
                <Select
                  placeholder="厂商"
                  allowClear
                  style={{ width: 140 }}
                  onChange={(value) =>
                    setFilters((prev) => ({ ...prev, vendor: value }))
                  }
                >
                  {vendors.map((v) => (
                    <Option key={v} value={v}>
                      {v}
                    </Option>
                  ))}
                </Select>
                <Select
                  placeholder="按违规类型筛选"
                  allowClear
                  style={{ width: 160 }}
                  onChange={handleViolationTypeChange}
                >
                  {VIOLATION_TYPES.map((v) => (
                    <Option key={v.value} value={v.value}>
                      {v.label}
                    </Option>
                  ))}
                </Select>
              </Space>

              <Table
                loading={loading}
                dataSource={apps}
                columns={columns}
                rowKey="id"
                rowSelection={rowSelection}
                pagination={{ pageSize: 10, showSizeChanger: true }}
                size="middle"
                scroll={{ y: 500 }}
              />
            </Card>
          </Col>

          <Col span={10}>
            <Card title="任务配置" style={{ marginBottom: 16 }}>
              <Form form={form} layout="vertical">
                <Form.Item
                  label="违规类型"
                  name="violation_type"
                  rules={[{ required: true, message: "请选择违规类型" }]}
                >
                  <Select
                    placeholder="选择违规类型"
                    onChange={handleViolationTypeChange}
                  >
                    {VIOLATION_TYPES.map((v) => (
                      <Option key={v.value} value={v.value}>
                        {v.label}
                      </Option>
                    ))}
                  </Select>
                </Form.Item>

                <Form.Item
                  label="任务标题"
                  name="title"
                  rules={[{ required: true, message: "请输入任务标题" }]}
                >
                  <Input placeholder="例如：隐私合规问题整改" />
                </Form.Item>

                <Form.Item label="整改要求项">
                  <Form.List
                    name="items"
                    rules={[
                      {
                        validator: async (_, items) => {
                          if (!items || items.length < 1) {
                            return Promise.reject(new Error("至少添加一项整改要求"));
                          }
                        },
                      },
                    ]}
                  >
                    {(fields, { add, remove }, { errors }) => (
                      <>
                        {fields.map(({ key, name, ...restField }) => (
                          <Space
                            key={key}
                            style={{ display: "flex", marginBottom: 8 }}
                            align="baseline"
                          >
                            <Form.Item
                              {...restField}
                              name={[name, "content"]}
                              rules={[
                                { required: true, message: "请输入整改内容" },
                              ]}
                              style={{ marginBottom: 0 }}
                            >
                              <Input
                                placeholder="整改要求内容"
                                style={{ width: 320 }}
                              />
                            </Form.Item>
                            <MinusCircleOutlined
                              onClick={() => remove(name)}
                              style={{ color: "#ff4d4f" }}
                            />
                          </Space>
                        ))}
                        <Form.Item style={{ marginBottom: 0 }}>
                          <Button
                            type="dashed"
                            onClick={() => add()}
                            block
                            icon={<PlusOutlined />}
                          >
                            添加整改要求项
                          </Button>
                          <Form.ErrorList errors={errors} />
                        </Form.Item>
                      </>
                    )}
                  </Form.List>
                </Form.Item>

                <Form.Item
                  label="整改截止时间"
                  name="deadline"
                  rules={[{ required: true, message: "请选择截止时间" }]}
                >
                  <DatePicker
                    showTime
                    style={{ width: "100%" }}
                    disabledDate={(current) =>
                      current && current < dayjs().startOf("day")
                    }
                    placeholder="选择截止时间"
                  />
                </Form.Item>

                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item
                      label="厂商对接人"
                      name="assignee_id"
                      rules={[{ required: true, message: "请选择对接人" }]}
                    >
                      <Select placeholder="选择对接人">
                        {vendorUsers.map((u) => (
                          <Option key={u.id} value={u.id}>
                            {u.name}（{u.company}）
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      label="治理派发人"
                      name="assigner_id"
                      rules={[{ required: true, message: "请选择派发人" }]}
                    >
                      <Select placeholder="选择派发人">
                        {governanceUsers.map((u) => (
                          <Option key={u.id} value={u.id}>
                            {u.name}
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </Col>
                </Row>
              </Form>
            </Card>

            {selectedRowKeys.length > 0 && (
              <Card title="已选应用预览">
                <List
                  size="small"
                  dataSource={selectedApps}
                  renderItem={(item) => (
                    <List.Item>
                      <Space>
                        <CheckCircleOutlined style={{ color: "#52c41a" }} />
                        <span style={{ fontWeight: 500 }}>{item.name}</span>
                        <Tag color="default">{item.vendor}</Tag>
                      </Space>
                    </List.Item>
                  )}
                />
              </Card>
            )}
          </Col>
        </Row>
      )}

      {step === 2 && (
        <Card>
          <Alert
            message="确认批量创建任务"
            description={`即将为 ${selectedRowKeys.length} 个应用创建整改任务，请确认以下信息。`}
            type="info"
            showIcon
            style={{ marginBottom: 24 }}
          />

          <Divider orientation="left">
            <Space>
              <TrophyOutlined />
              厂商信用档位与管控规则
            </Space>
          </Divider>
          <Row gutter={16} style={{ marginBottom: 24 }}>
            {Object.values(vendorCreditMap).map((credit) => (
              <Col span={12} key={credit.vendor}>
                <Card
                  size="small"
                  style={{
                    background:
                      credit.level === "green"
                        ? "#f6ffed"
                        : credit.level === "yellow"
                          ? "#fffbe6"
                          : "#fff1f0",
                    borderColor:
                      credit.level === "green"
                        ? "#52c41a"
                        : credit.level === "yellow"
                          ? "#faad14"
                          : "#f5222d",
                  }}
                >
                  <Space direction="vertical" size={8} style={{ width: "100%" }}>
                    <Space>
                      <span style={{ fontWeight: 500 }}>{credit.vendor}</span>
                      <Tag
                        color={
                          credit.level === "green"
                            ? "success"
                            : credit.level === "yellow"
                              ? "warning"
                              : "error"
                        }
                      >
                        {credit.level_label}
                      </Tag>
                      <span>
                        信用分：
                        <span
                          style={{
                            fontWeight: 600,
                            color:
                              credit.level === "green"
                                ? "#52c41a"
                                : credit.level === "yellow"
                                  ? "#faad14"
                                  : "#f5222d",
                          }}
                        >
                          {credit.score}
                        </span>
                      </span>
                    </Space>
                    <div
                      style={{
                        padding: "8px 12px",
                        background: "rgba(255,255,255,0.8)",
                        borderRadius: 4,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ marginBottom: 4 }}>
                        <ClockCircleOutlined style={{ color: "#faad14" }} />{" "}
                        截止时间：
                        {credit.control_rules?.deadlineShortenDays > 0 ? (
                          <span style={{ color: "#f5222d" }}>
                            将自动缩短{" "}
                            {credit.control_rules.deadlineShortenDays} 天
                          </span>
                        ) : (
                          <span style={{ color: "#52c41a" }}>按常规设置</span>
                        )}
                      </div>
                      <div>
                        <CheckCircleOutlined
                          style={{
                            color: credit.control_rules?.signoffRequired
                              ? "#f5222d"
                              : "#52c41a",
                          }}
                        />{" "}
                        复查要求：
                        {credit.control_rules?.signoffRequired ? (
                          <span style={{ color: "#f5222d" }}>需双人会签通过</span>
                        ) : (
                          <span style={{ color: "#52c41a" }}>单人复查即可通过</span>
                        )}
                      </div>
                    </div>
                  </Space>
                </Card>
              </Col>
            ))}
          </Row>

          <Divider orientation="left">任务信息</Divider>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <div style={{ color: "#999", fontSize: 12 }}>违规类型</div>
              <div style={{ fontWeight: 500, fontSize: 16 }}>
                {form.getFieldValue("violation_type")}
              </div>
            </Col>
            <Col span={8}>
              <div style={{ color: "#999", fontSize: 12 }}>任务标题</div>
              <div style={{ fontWeight: 500, fontSize: 16 }}>
                {form.getFieldValue("title")}
              </div>
            </Col>
            <Col span={8}>
              <div style={{ color: "#999", fontSize: 12 }}>截止时间</div>
              <div style={{ fontWeight: 500, fontSize: 16, color: "#fa8c16" }}>
                {form.getFieldValue("deadline")?.format("YYYY-MM-DD HH:mm")}
              </div>
            </Col>
          </Row>

          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}>
              <div style={{ color: "#999", fontSize: 12 }}>厂商对接人</div>
              <div style={{ fontWeight: 500 }}>
                {vendorUsers.find(
                  (u) => u.id === form.getFieldValue("assignee_id"),
                )?.name || "-"}
              </div>
            </Col>
            <Col span={8}>
              <div style={{ color: "#999", fontSize: 12 }}>派发人</div>
              <div style={{ fontWeight: 500 }}>
                {governanceUsers.find(
                  (u) => u.id === form.getFieldValue("assigner_id"),
                )?.name || "-"}
              </div>
            </Col>
          </Row>

          <div style={{ marginBottom: 24 }}>
            <div style={{ color: "#999", fontSize: 12, marginBottom: 8 }}>
              整改要求项（共 {form.getFieldValue("items")?.length || 0} 项）
            </div>
            <List
              size="small"
              bordered
              dataSource={form.getFieldValue("items") || []}
              renderItem={(item, idx) => (
                <List.Item>
                  <Checkbox checked disabled />
                  {idx + 1}. {item.content}
                </List.Item>
              )}
            />
          </div>

          <Divider orientation="left">
            将为以下应用创建任务（{selectedApps.length} 个）
          </Divider>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 24,
            }}
          >
            {selectedApps.map((a) => (
              <Tag key={a.id} color="blue" style={{ padding: "4px 12px" }}>
                {a.name}（{a.vendor}）
              </Tag>
            ))}
          </div>

          <Space>
            <Button onClick={() => setStep(1)}>返回修改</Button>
            <Button
              type="primary"
              loading={submitting}
              onClick={handleSubmit}
              size="large"
            >
              确认批量创建任务
            </Button>
          </Space>
        </Card>
      )}

      {step === 3 && createdResult && (
        <Card>
          <Alert
            message="批量创建成功！"
            description={`已成功创建 ${createdResult.created_count} 个整改任务`}
            type="success"
            showIcon
            icon={<CheckCircleOutlined />}
            style={{ marginBottom: 24 }}
          />

          <Divider orientation="left">创建的任务列表</Divider>
          <Table
            dataSource={createdResult.tasks}
            rowKey="id"
            pagination={false}
            size="middle"
            columns={[
              { title: "应用名称", dataIndex: "app_name", key: "app_name" },
              { title: "包名", dataIndex: "package_name", key: "package_name" },
              { title: "厂商", dataIndex: "vendor", key: "vendor" },
              {
                title: "信用档位",
                key: "credit_level",
                render: (_, record) => {
                  const credit = vendorCreditMap[record.vendor];
                  if (!credit) return "-";
                  return (
                    <Tag
                      color={
                        credit.level === "green"
                          ? "success"
                          : credit.level === "yellow"
                            ? "warning"
                            : "error"
                      }
                    >
                      {credit.level_label}（{credit.score}分）
                    </Tag>
                  );
                },
              },
              {
                title: "管控规则",
                key: "rules",
                render: (_, record) => {
                  const credit = vendorCreditMap[record.vendor];
                  if (!credit) return "-";
                  return (
                    <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
                      <div>
                        {credit.control_rules?.deadlineShortenDays > 0 ? (
                          <span style={{ color: "#f5222d" }}>
                            截止缩短 {credit.control_rules.deadlineShortenDays} 天
                          </span>
                        ) : (
                          <span style={{ color: "#52c41a" }}>常规截止</span>
                        )}
                      </div>
                      <div>
                        {credit.control_rules?.signoffRequired ? (
                          <span style={{ color: "#f5222d" }}>双人会签</span>
                        ) : (
                          <span style={{ color: "#52c41a" }}>单人复查</span>
                        )}
                      </div>
                    </Space>
                  );
                },
              },
              { title: "任务标题", dataIndex: "title", key: "title" },
              { title: "对接人", dataIndex: "assignee_name", key: "assignee_name" },
              {
                title: "截止时间",
                dataIndex: "deadline",
                key: "deadline",
                render: (v) => dayjs(v).format("YYYY-MM-DD HH:mm"),
              },
            ]}
          />

          <div style={{ marginTop: 24 }}>
            <Space>
              <Button onClick={() => navigate("/tasks")}>查看全部任务</Button>
              <Button type="primary" onClick={() => {
                setStep(1);
                setSelectedRowKeys([]);
                setCreatedResult(null);
                form.resetFields();
              }}>
                继续批量创建
              </Button>
            </Space>
          </div>
        </Card>
      )}
    </div>
  );
};

export default BatchCreateTask;
