// constants/Config.ts
export const CONFIG = {
  // Defaults
  DEFAULT_LOCAL_IP: '192.168.8.11:1010',
  DEFAULT_PROD_DOMAIN: 'apro.sandslab.com',
  API_PATH: '/api',

  // Helper to build full URL
  formatURL: (host: string) => {
    // If it's a numeric IP (with or without port), use http, otherwise use https
    const isIP = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}/.test(host);
    const protocol = isIP ? 'http' : 'https';
    
    // Clean host (remove protocol if user accidentally typed it)
    const cleanHost = host.replace(/^https?:\/\//, '').replace(/\/$/, '');
    
    return `${protocol}://${cleanHost}${CONFIG.API_PATH}`;
  },

  get LOCAL_URL() {
    return this.formatURL(this.DEFAULT_LOCAL_IP);
  },

  get PROD_URL() {
    return this.formatURL(this.DEFAULT_PROD_DOMAIN);
  }
};
