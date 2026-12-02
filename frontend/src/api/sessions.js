import axiosInstance from "../lib/axios";

export const sessionApi = {
  createSession: async (data) => {
    const response = await axiosInstance.post("/sessions", data);
    return response.data;
  },

  getActiveSessions: async () => {
    const response = await axiosInstance.get("/sessions/active");
    return response.data;
  },
  getMyRecentSessions: async () => {
    const response = await axiosInstance.get("/sessions/my-recent");
    return response.data;
  },

  getSessionById: async (id) => {
    const response = await axiosInstance.get(`/sessions/${id}`);
    return response.data;
  },

  joinSession: async (id) => {
    const response = await axiosInstance.post(`/sessions/${id}/join`);
    return response.data;
  },
  endSession: async (id) => {
    const response = await axiosInstance.post(`/sessions/${id}/end`);
    return response.data;
  },
  updateSettings: async ({ id, ...settings }) => {
    const response = await axiosInstance.patch(`/sessions/${id}/settings`, settings);
    return response.data;
  },
  addFlag: async ({ id, kind, detail }) => {
    const response = await axiosInstance.post(`/sessions/${id}/flags`, { kind, detail });
    return response.data;
  },
  closeFlag: async ({ id, flagId, durationMs }) => {
    const response = await axiosInstance.patch(`/sessions/${id}/flags/${flagId}`, { durationMs });
    return response.data;
  },
  heartbeat: async (id) => {
    const response = await axiosInstance.post(`/sessions/${id}/heartbeat`);
    return response.data;
  },
  analyze: async ({ id, code, language, stats }) => {
    const response = await axiosInstance.post(`/sessions/${id}/analyze`, { code, language, stats });
    return response.data;
  },
  getStreamToken: async () => {
    const response = await axiosInstance.get(`/chat/token`);
    return response.data;
  },
};
