module.exports = {
  apps: [
    {
      name: 'web',
      cwd: '/app/apps/web',
      script: 'node',
      args: '.next/server/main.js',
      env: {
        NODE_ENV: 'production',
        APP_SCOPE: 'web'
      }
    },
    {
      name: 'workers',
      cwd: '/app/apps/workers',
      script: 'node',
      args: 'dist/index.js',
      env: {
        NODE_ENV: 'production',
        APP_SCOPE: 'workers'
      }
    }
  ]
};