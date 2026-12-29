// How PM2 runs the shop when it runs as several copies (scripts/shop-processes.sh starts it).
//
// Each copy is its own Node process on its own port (SHOP_PORT, SHOP_PORT + 1, ...), and Nginx shares
// requests between them. They are separate processes, not PM2's "cluster", so that one copy can tell the
// others, port by port, to refresh their cached pages when a price changes (lib/refresh.ts).
//
// All copies carry the name "deed-commerce", so the usual deploy line restarts every one of them:
//   pm2 restart deed-commerce --update-env
const copies = Math.max(1, Math.min(8, Number(process.env.SHOP_COPIES) || 3));
const firstPort = Number(process.env.SHOP_PORT) || 3100;
const ports = Array.from({ length: copies }, (_, i) => firstPort + i);

module.exports = {
  apps: [
    {
      name: process.env.SHOP_NAME || "deed-commerce",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start",
      exec_mode: "fork",
      instances: copies,
      // PM2 gives the first copy PORT, the next PORT + 1, and so on.
      increment_var: "PORT",
      env: {
        NODE_ENV: "production",
        PORT: firstPort,
        // Every copy's port, so each can reach the others. One copy alone has nobody to tell.
        SHOP_PORTS: copies > 1 ? ports.join(",") : "",
      },
      max_memory_restart: "1G",
      kill_timeout: 8000,
    },
  ],
};
