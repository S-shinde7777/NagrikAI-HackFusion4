import axios from "axios";

const apiUrl =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

const baseURL = `${apiUrl.replace(/\/+$/, "")}/api`;

const api = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

// Attach JWT automatically to protected API requests.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nagrikai_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export default api;
