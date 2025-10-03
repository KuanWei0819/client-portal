import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshResponse = await axios.post(`${API_BASE_URL}/auth/refresh`, {}, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('authToken')}`
          }
        });

        const newToken = refreshResponse.data.token;
        localStorage.setItem('authToken', newToken);

        // Retry original request with new token
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        // Refresh failed, redirect to login
        localStorage.removeItem('authToken');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (provider) => {
    return api.get(`/auth/${provider}`);
  },
  
  logout: () => {
    return api.post('/auth/logout');
  },
  
  getCurrentUser: () => {
    return api.get('/auth/me');
  },
  
  verifyToken: () => {
    return api.get('/auth/verify');
  },
  
  refreshToken: () => {
    return api.post('/auth/refresh');
  }
};

// Customer API
export const customerAPI = {
  getProfile: () => {
    return api.get('/customers/profile');
  },
  
  updateProfile: (data) => {
    return api.put('/customers/profile', data);
  },
  
  getStats: () => {
    return api.get('/customers/stats');
  }
};

// Orders API
export const ordersAPI = {
  getOrders: (params = {}) => {
    return api.get('/orders', { params });
  },
  
  getOrder: (orderId) => {
    return api.get(`/orders/${orderId}`);
  },
  
  getOrderSummary: () => {
    return api.get('/orders/stats/summary');
  },
  
  searchOrders: (query, limit = 10) => {
    return api.get(`/orders/search/${encodeURIComponent(query)}`, {
      params: { limit }
    });
  }
};

export default api;
