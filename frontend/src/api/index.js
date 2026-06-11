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

export default api;
