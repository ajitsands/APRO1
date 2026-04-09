import axios from 'axios';
import storage from './storage';

// --- CONNECTION SETTINGS ---
const USE_LOCAL_SERVER = true; // Set to true for local development
const LOCAL_IP = '192.168.100.4:1010'; // Your local machine IP
const PROD_DOMAIN = 'apro.sandslab.com';
// ---------------------------

const BASE_URL = USE_LOCAL_SERVER 
  ? `http://${LOCAL_IP}/api` 
  : `https://${PROD_DOMAIN}/api`;

// Detect if running on a live server (Not local IP or localhost)
export const IS_LIVE_SERVER = !BASE_URL.includes('192.168.') && 
                              !BASE_URL.includes('10.') && 
                              !BASE_URL.includes('127.0.0.1') && 
                              !BASE_URL.includes('localhost');

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
});

export const setAuthToken = async (userId: string) => {
  await storage.setItem('user_id', userId);
};

export const getUserId = async () => {
  return await storage.getItem('user_id');
};

export default api;
