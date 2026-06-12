import React from "react";
import { Routes, Route } from "react-router-dom";
import AppLayout from "./components/AppLayout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import AppList from "./pages/AppList.jsx";
import AppDetail from "./pages/AppDetail.jsx";
import TaskList from "./pages/TaskList.jsx";
import Stats from "./pages/Stats.jsx";
import BatchCreateTask from "./pages/BatchCreateTask.jsx";
import VendorWorkbench from "./pages/VendorWorkbench.jsx";
import CreditRanking from "./pages/CreditRanking.jsx";
import CreditDetail from "./pages/CreditDetail.jsx";

function App() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/apps" element={<AppList />} />
        <Route path="/apps/:id" element={<AppDetail />} />
        <Route path="/tasks" element={<TaskList />} />
        <Route path="/tasks/batch" element={<BatchCreateTask />} />
        <Route path="/vendor-workbench" element={<VendorWorkbench />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/credit" element={<CreditRanking />} />
        <Route path="/credit/:vendor" element={<CreditDetail />} />
      </Routes>
    </AppLayout>
  );
}

export default App;
