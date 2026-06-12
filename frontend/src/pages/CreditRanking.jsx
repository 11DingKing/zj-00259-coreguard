import React, { useState, useEffect } from "react";
import {
  Card,
  Table,
  Tag,
  Select,
  Input,
  Button,
  Space,
  Row,
  Col,
  Statistic,
  Progress,
  Tooltip,
} from "antd";
import {
  TrophyOutlined,
  RiseOutlined,
  FallOutlined,
  SearchOutlined,
  TeamOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { getCreditRanking, getCreditDistribution, getCreditLevels } from "../api";

const { Option } = Select;
const { Search } = Input;

const CreditRanking = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [ranking, setRanking] = useState([]);
  const [distribution, setDistribution] = useState([]);
  const [creditLevels, setCreditLevels] = useState({});
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0,
  });
  const [levelFilter, setLevelFilter] = useState("");
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadRanking();
  }, [levelFilter, keyword, pagination.current, pagination.pageSize]);

  const loadData = async () => {
    try {
      const [distData, levelsData] = await Promise.all([
        getCreditDistribution(),
        getCreditLevels(),
      ]);
      setDistribution(distData?.distribution || []);
      setCreditLevels(levelsData || {});
    } catch (err) {
      console.error("加载信用分配置失败", err);
    }
  };

  const loadRanking = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        pageSize: pagination.pageSize,
      };
      if (levelFilter) params.level = levelFilter;
      if (keyword) params.keyword = keyword;

      const data = await getCreditRanking(params);
      setRanking(data.list || []);
      setPagination((prev) => ({ ...prev, total: data.total || 0 }));
    } catch (err) {
      console.error("加载信用排行榜失败", err);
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
      pass_on_time: "按期通过",
      pass_late: "逾期通过",
      rejected: "被打回",
      overdue: "逾期未办",
      restricted: "限制推荐",
      offline: "暂时下架",
      manual: "手动调整",
    };
    return texts[type] || type;
  };

  const getRankIcon = (index) => {
    if (index === 0) {
      return <TrophyOutlined style={{ color: "#faad14", fontSize: 20 }} />;
    }
    if (index === 1) {
      return <TrophyOutlined style={{ color: "#bfbfbf", fontSize: 18 }} />;
    }
    if (index === 2) {
      return <TrophyOutlined style={{ color: "#d48806", fontSize: 16 }} />;
    }
    return <span style={{ color: "#999" }}>{index + 1}</span>;
  };

  const columns = [
    {
      title: "排名",
      key: "rank",
      width: 80,
      align: "center",
      render: (_, __, index) => (
        <div style={{ fontWeight: 600 }}>
          {getRankIcon(
            index + (pagination.current - 1) * pagination.pageSize,
          )}
        </div>
      ),
    },
    {
      title: "厂商",
      dataIndex: "vendor",
      key: "vendor",
      width: 180,
      render: (val) => (
        <span style={{ fontWeight: 500, cursor: "pointer", color: "#1890ff" }}>
          {val}
        </span>
      ),
    },
    {
      title: "档位",
      dataIndex: "level",
      key: "level",
      width: 100,
      render: (val, record) => (
        <Tag
          color={val === "green" ? "success" : val === "yellow" ? "warning" : "error"}
          style={{ fontSize: 14, padding: "4px 12px", borderRadius: 4 }}
        >
          {record.level_label}
        </Tag>
      ),
    },
    {
      title: "信用分",
      dataIndex: "score",
      key: "score",
      width: 200,
      render: (val, record) => (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: getLevelColor(record.level),
              }}
            >
              {val}
            </span>
            <span style={{ color: "#999", fontSize: 12 }}>/ 100</span>
          </div>
          <Progress
            percent={val}
            showInfo={false}
            size="small"
            strokeColor={getLevelColor(record.level)}
            style={{ width: 150, marginTop: 4 }}
          />
        </div>
      ),
    },
    {
      title: "应用数",
      dataIndex: "app_count",
      key: "app_count",
      width: 80,
      align: "center",
    },
    {
      title: "任务统计",
      key: "tasks",
      width: 200,
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <div>
            <span style={{ color: "#999" }}>总任务：</span>
            {record.total_tasks || 0}
          </div>
          <div>
            <span style={{ color: "#52c41a" }}>通过：</span>
            {record.passed_tasks || 0}
            <span style={{ color: "#999", margin: "0 8px" }}>|</span>
            <span style={{ color: "#f5222d" }}>打回：</span>
            {record.rejected_tasks || 0}
          </div>
        </Space>
      ),
    },
    {
      title: "管控规则",
      key: "rules",
      width: 200,
      render: (_, record) => {
        const rules = record.control_rules || {};
        return (
          <Space direction="vertical" size={0} style={{ fontSize: 12 }}>
            <div>
              <span style={{ color: "#999" }}>截止时间：</span>
              {rules.deadlineShortenDays > 0 ? (
                <span style={{ color: "#f5222d" }}>
                  缩短 {rules.deadlineShortenDays} 天
                </span>
              ) : (
                <span style={{ color: "#52c41a" }}>常规</span>
              )}
            </div>
            <div>
              <span style={{ color: "#999" }}>复查要求：</span>
              {rules.signoffRequired ? (
                <span style={{ color: "#f5222d" }}>双人会签</span>
              ) : (
                <span style={{ color: "#52c41a" }}>单人复查</span>
              )}
            </div>
          </Space>
        );
      },
    },
    {
      title: "操作",
      key: "action",
      width: 120,
      render: (_, record) => (
        <Button type="link" onClick={() => navigate(`/credit/${record.vendor}`)}>
          查看详情
        </Button>
      ),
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
    setKeyword(value);
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const handleLevelChange = (value) => {
    setLevelFilter(value);
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>
        <Space>
          <TrophyOutlined style={{ color: "#faad14" }} />
          厂商信用排行榜
        </Space>
      </h2>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        {distribution.map((item) => (
          <Col span={8} key={item.level}>
            <Card
              style={{
                background: getLevelBgColor(item.level),
                borderColor: getLevelColor(item.level),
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
                valueStyle={{ color: getLevelColor(item.level) }}
                prefix={<TeamOutlined />}
                suffix="个厂商"
              />
              <div style={{ marginTop: 8, fontSize: 12, color: "#666" }}>
                平均分：{item.avg_score} 分 | 最高：{item.max_score} 分 | 最低：
                {item.min_score} 分
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card>
        <div style={{ marginBottom: 16 }}>
          <Space wrap>
            <Select
              placeholder="按档位筛选"
              allowClear
              style={{ width: 150 }}
              value={levelFilter || undefined}
              onChange={handleLevelChange}
            >
              <Option value="green">绿牌</Option>
              <Option value="yellow">黄牌</Option>
              <Option value="red">红牌</Option>
            </Select>
            <Search
              placeholder="搜索厂商名称"
              allowClear
              style={{ width: 250 }}
              onSearch={handleSearch}
              onChange={(e) => {
                if (!e.target.value) handleSearch("");
              }}
              prefix={<SearchOutlined />}
            />
            <Tooltip title="信用分规则：按期通过+5分，逾期通过+2分，被打回-10分，逾期-8分，限制推荐-15分，暂时下架-25分。满分100分，最低0分。">
              <Button icon={<InfoCircleOutlined />}>计分规则</Button>
            </Tooltip>
          </Space>
        </div>

        <Table
          loading={loading}
          dataSource={ranking}
          columns={columns}
          rowKey="vendor"
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 个厂商`,
          }}
          onChange={handleTableChange}
          onRow={(record) => ({
            onClick: () => navigate(`/credit/${record.vendor}`),
            style: { cursor: "pointer" },
          })}
        />
      </Card>
    </div>
  );
};

export default CreditRanking;
