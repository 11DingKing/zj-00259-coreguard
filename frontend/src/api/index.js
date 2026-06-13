import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  timeout: 10000,
});

export const getApps = (params) =>
  api.get("/apps", { params }).then((res) => res.data);
export const getAppDetail = (id) =>
  api.get(`/apps/${id}`).then((res) => res.data);
export const updateAppStatus = (id, status) =>
  api.put(`/apps/${id}/status`, { status }).then((res) => res.data);
export const createApp = (data) =>
  api.post("/apps", data).then((res) => res.data);
export const getAppVendors = () =>
  api.get("/apps/vendors").then((res) => res.data);

export const getTasks = (params) =>
  api.get("/tasks", { params }).then((res) => res.data);
export const getTaskDetail = (id) =>
  api.get(`/tasks/${id}`).then((res) => res.data);
export const createTask = (data) =>
  api.post("/tasks", data).then((res) => res.data);
export const submitTask = (id, data) =>
  api.put(`/tasks/${id}/submit`, data).then((res) => res.data);
export const reviewTask = (id, data) =>
  api.put(`/tasks/${id}/review`, data).then((res) => res.data);

export const getStatsOverview = () =>
  api.get("/stats/overview").then((res) => res.data);
export const getStatsByViolationType = () =>
  api.get("/stats/by-violation-type").then((res) => res.data);
export const getStatsByVendor = () =>
  api.get("/stats/by-vendor").then((res) => res.data);

export const getUsers = (params) =>
  api.get("/users", { params }).then((res) => res.data);
export const getUserDetail = (id) =>
  api.get(`/users/${id}`).then((res) => res.data);

export const createBatchTasks = (data) =>
  api.post("/tasks/batch", data).then((res) => res.data);
export const batchSubmitTasks = (data) =>
  api.put("/tasks/batch-submit", data).then((res) => res.data);

export const getUserTodos = (userId, params) =>
  api.get(`/users/${userId}/todos`, { params }).then((res) => res.data);

export const getStatsByAssignee = () =>
  api.get("/stats/by-assignee").then((res) => res.data);

export const getCreditRanking = (params) =>
  api.get("/credit/ranking", { params }).then((res) => res.data);

export const getCreditDetail = (vendor) =>
  api.get(`/credit/${vendor}`).then((res) => res.data);

export const getVendorCreditLevel = (vendor) =>
  api.get(`/credit/${vendor}/level`).then((res) => res.data);

export const getCreditDistribution = () =>
  api.get("/stats/credit-distribution").then((res) => res.data);

export const getCreditLevels = () =>
  api.get("/credit/levels").then((res) => res.data);

export const checkOverdueTasks = () =>
  api.post("/credit/check-overdue").then((res) => res.data);

export default api;
