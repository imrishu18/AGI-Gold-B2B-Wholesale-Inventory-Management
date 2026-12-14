import axios from 'axios';
import { env } from '../lib/env';

// Validate base URL existence
if (!env.VITE_API_BASE_URL) {
  console.error('VITE_API_BASE_URL is missing. API calls will fail.');
}

export const apiClient = axios.create({
  baseURL: env.VITE_API_BASE_URL || '/api/v1',
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'x-admin-client': 'true',
  },
});

export const apiUploadClient = axios.create({
  baseURL: env.VITE_API_BASE_URL || '/api/v1',
  timeout: 120000, // 120s timeout for uploads
  withCredentials: true,
  headers: {
    // Let browser set Content-Type with boundary for multipart/form-data
    'Accept': 'application/json',
    'x-admin-client': 'true',
  },
});
