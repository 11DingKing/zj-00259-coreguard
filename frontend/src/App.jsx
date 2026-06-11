import React from "react";
import { Routes, Route } from "react-router-dom";
import AppLayout from "./components/AppLayout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import AppList from "./pages/AppList.jsx";
import AppDetail from "./pages/AppDetail.jsx";
import TaskList from "./pages/TaskList.jsx";
import Stats from "./pages/Stats.jsx";

function App() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/apps" element={<AppList />} />
        <Route path="/apps/:id" element={<AppDetail />} />
        <Route path="/tasks" element={<TaskList />} />
        <Route path="/stats" element={<Stats />} />
      </Routes>
    </AppLayout>
  );
}

export default App;
