import React from "react";
import { Layout, Menu, theme } from "antd";
import { useNavigate, useLocation } from "react-router-dom";
import {
  DashboardOutlined,
  AppstoreOutlined,
  UnorderedListOutlined,
  BarChartOutlined,
} from "@ant-design/icons";

const { Header, Content, Footer, Sider } = Layout;

const AppLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  const menuItems = [
    { key: "/", icon: <DashboardOutlined />, label: "工作台" },
    { key: "/apps", icon: <AppstoreOutlined />, label: "应用管理" },
    { key: "/tasks", icon: <UnorderedListOutlined />, label: "整改任务" },
    { key: "/stats", icon: <BarChartOutlined />, label: "数据统计" },
  ];

  const getSelectedKey = () => {
    if (location.pathname.startsWith("/apps/")) return "/apps";
    return location.pathname;
  };

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Sider breakpoint="lg" collapsedWidth="0">
        <div className="app-logo">CoreGuard</div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[getSelectedKey()]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          className="app-header"
          style={{ background: colorBgContainer, padding: "0 24px" }}
        >
          <div style={{ fontSize: 18, fontWeight: 600 }}>
            违规应用治理协同工作台
          </div>
        </Header>
        <Content
          style={{
            margin: "24px 16px",
            padding: 24,
            minHeight: 280,
            background: colorBgContainer,
            borderRadius: borderRadiusLG,
          }}
        >
          {children}
        </Content>
        <Footer style={{ textAlign: "center" }}>
          CoreGuard 违规应用治理平台 ©{new Date().getFullYear()}
        </Footer>
      </Layout>
    </Layout>
  );
};

export default AppLayout;
