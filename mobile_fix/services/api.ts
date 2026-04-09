import axios from 'axios';
import storage from './storage';
import { CONFIG } from '../constants/Config';

// Get current environment from storage (Sync helper)
let currentBaseURL = CONFIG.PROD_URL;

const api = axios.create({
  baseURL: currentBaseURL,
  timeout: 30000,
});

// Function to refresh the API base URL from storage
export const refreshAPIConfig = async () => {
  const customUrl = await storage.getItem('custom_server_url');
  
  if (customUrl) {
    api.defaults.baseURL = CONFIG.formatURL(customUrl);
  } else {
    const env = await storage.getItem('env_mode'); // 'local' or 'live'
    if (env === 'local') {
      api.defaults.baseURL = CONFIG.LOCAL_URL;
    } else {
      api.defaults.baseURL = CONFIG.PROD_URL;
    }
  }
  return api.defaults.baseURL;
};

// Initialize the API with the saved environment preference
refreshAPIConfig();

export const setAuthToken = async (userId: string) => {
  await storage.setItem('user_id', userId);
};

export const getUserId = async () => {
  return await storage.getItem('user_id');
};

export default api;
