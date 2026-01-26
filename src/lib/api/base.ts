/**
 * Base API URL configuration
 * Dynamically determines the API URL if not explicitly set via environment variables.
 */

const getApiBaseUrl = () => {
  if (import.meta.env.PUBLIC_API_URL) {
    return import.meta.env.PUBLIC_API_URL;
  }
  
  // In browser environment, if we're not on localhost, 
  // try to use the current hostname with the default API port (8081)
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return `${window.location.protocol}//${window.location.hostname}:8081`;
  }
  
  return "http://localhost:8081";
};

export const API_BASE_URL = getApiBaseUrl();
