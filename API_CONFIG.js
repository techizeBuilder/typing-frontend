/**
 * CENTRALIZED API CONFIGURATION
 * =============================
 * This is the SINGLE PLACE where the API URL is defined.
 * Change this URL once to deploy the entire application (web + desktop).
 *
 * DEPLOYMENT STEPS:
 * 1. Update API_URL below
 * 2. For Web: Environment variable will auto-load
 * 3. For Desktop: Rebuild and generate new EXE
 */

const API_CONFIG = {
  // ⚠️  CHANGE THIS WHEN DEPLOYING TO PRODUCTION
  API_BASE_URL: 'https://balajityping.in/api',

  // Supported environments
  ENVIRONMENTS: {
    development: 'http://localhost:3012/api',
    staging: 'https://staging-api.yourdomain.com/api',
    production: 'https://balajityping.in/api',
  },
};

module.exports = API_CONFIG;
