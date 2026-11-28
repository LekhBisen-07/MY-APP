# MyApp Data Server

Runs on your laptop. It is the only thing that talks to PostgreSQL, so the database password never goes to users' PCs.

## One-time setup
1. Install Node.js (LTS) from nodejs.org.
2. Open a terminal in the `server` folder and run:
       npm install

## Start the server (PowerShell)
    $env:DATABASE_URL="postgresql://myapp_user:YOUR_DB_PASSWORD@localhost:5432/myapp"
    $env:ADMIN_PASSWORD="choose-an-admin-password"
    npm start

The first time, this creates the login tables and the admin account (`admin` by default).
Keep the window open while people use the app.

## Let people outside your network use it (test)
Install Cloudflare Tunnel (`cloudflared`), then run in another terminal:
    cloudflared tunnel --url http://localhost:8080
It prints an https address. Put that address in `serverUrl` in `renderer.js`, then build the app.

Only the server is exposed this way. Never open PostgreSQL (port 5432) to the internet.

## Dashboard
Open http://localhost:8080 on this laptop, or the tunnel address, and sign in.
Admins can create tables and columns, and manage users. Everyone can add, edit, and delete entries.
