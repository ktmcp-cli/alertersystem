import axios from 'axios';
import { getConfig } from './config.js';

const BASE_URL = 'https://api.alertersystem.com';

function getToken() {
  const token = getConfig('token');
  if (!token) {
    throw new Error('Bearer token not configured. Run: alertersystem config set token YOUR_TOKEN');
  }
  return token;
}

function handleApiError(error) {
  if (error.response) {
    const status = error.response.status;
    const data = error.response.data;
    if (status === 401 || status === 403) {
      throw new Error('Authentication failed. Check your token: alertersystem config set token YOUR_TOKEN');
    } else if (status === 429) {
      throw new Error('Rate limit exceeded. Please wait before retrying.');
    } else if (status === 404) {
      throw new Error('Resource not found.');
    } else {
      const message = data?.error || data?.message || JSON.stringify(data);
      throw new Error(`API Error (${status}): ${message}`);
    }
  } else if (error.request) {
    throw new Error('No response from Alerter System API. Check your internet connection.');
  } else {
    throw error;
  }
}

function getHeaders() {
  return {
    'Authorization': `Bearer ${getToken()}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
}

async function apiGet(path, params = {}) {
  try {
    const response = await axios.get(`${BASE_URL}${path}`, {
      headers: getHeaders(),
      params
    });
    return response.data;
  } catch (error) {
    handleApiError(error);
  }
}

async function apiPost(path, data = {}) {
  try {
    const response = await axios.post(`${BASE_URL}${path}`, data, {
      headers: getHeaders()
    });
    return response.data;
  } catch (error) {
    handleApiError(error);
  }
}

async function apiDelete(path) {
  try {
    const response = await axios.delete(`${BASE_URL}${path}`, {
      headers: getHeaders()
    });
    return response.data;
  } catch (error) {
    handleApiError(error);
  }
}

async function apiPatch(path, data = {}) {
  try {
    const response = await axios.patch(`${BASE_URL}${path}`, data, {
      headers: getHeaders()
    });
    return response.data;
  } catch (error) {
    handleApiError(error);
  }
}

// ============================================================
// ALERTS
// ============================================================

export async function listAlerts(params = {}) {
  return await apiGet('/alerts', params);
}

export async function getAlert(alertId) {
  return await apiGet(`/alerts/${alertId}`);
}

export async function acknowledgeAlert(alertId) {
  return await apiPatch(`/alerts/${alertId}/acknowledge`, {});
}

export async function resolveAlert(alertId) {
  return await apiPatch(`/alerts/${alertId}/resolve`, {});
}

// ============================================================
// MONITORS
// ============================================================

export async function listMonitors(params = {}) {
  return await apiGet('/monitors', params);
}

export async function getMonitor(monitorId) {
  return await apiGet(`/monitors/${monitorId}`);
}

export async function createMonitor({ name, url, interval, type }) {
  return await apiPost('/monitors', { name, url, interval, type });
}

export async function deleteMonitor(monitorId) {
  return await apiDelete(`/monitors/${monitorId}`);
}

// ============================================================
// NOTIFICATIONS
// ============================================================

export async function listNotifications(params = {}) {
  return await apiGet('/notifications', params);
}

export async function getNotification(notificationId) {
  return await apiGet(`/notifications/${notificationId}`);
}
