const config = {
  // Use environment variable if available, otherwise fallback to localhost
  url: process.env.REACT_APP_API_URL || "http://localhost:8085"
};

export default config;
