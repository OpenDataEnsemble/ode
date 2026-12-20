---
sidebar_position: 6
title: Synkronus Quickstart
---

# Synkronus Quickstart — Deploy in Minutes

Get a full **Synkronus server** running in minutes with Docker or Podman, including database, automated HTTPS, and portal UI.

> **TL;DR:** Clone, run installer, done. See [Easiest: Run the Installer](#easiest-run-the-installer).

---

## What you get

- ✅ **Synkronus server** — REST API for mobile app sync
- ✅ **PostgreSQL database** — Data persistence
- ✅ **Synkronus Portal** — Web UI for admin tasks
- ✅ **Caddy reverse proxy** — Auto TLS/HTTPS (Let's Encrypt)
- ✅ **Single Docker volume** — All data in one place
- ✅ **Works locally or in cloud** — GitHub Codespaces ready

---

## Prerequisites

**Docker or Podman**

```bash
# macOS (Homebrew)
brew install podman podman-compose

# Ubuntu/Debian
sudo apt update && sudo apt install -y podman podman-compose git
```

**Git** — Clone the repository

---

## Easiest: Run the Installer ⭐

The installer generates strong passwords, configures TLS, and handles everything.

```bash
# 1. Clone the repository
git clone --depth 1 https://github.com/OpenDataEnsemble/synkronus-quickstart.git server
cd server

# 2. Run the installer
chmod +x ./install.sh
./install.sh

# 3. Start the stack
podman compose up -d
```

The installer will ask:

**Do you have a domain name?**

- **Yes** → Enter your domain (e.g., `myserver.com`)
  - Caddy obtains a real TLS certificate from Let's Encrypt
  - Access: `https://myserver.com`

- **No, use public IP** → Enter your server's IP
  - Caddy uses `<ip>.sslip.io` (real certificate)
  - Access: `https://<ip>.sslip.io`

- **No, localhost** → Local testing only
  - HTTP on `localhost:80`
  - Access: `http://localhost`

**Output:**
```
Admin username: admin
Admin password: < strong password saved >
```

Save these credentials!

---

## After setup

### Access the portal

- **Domain:** `https://myserver.com`
- **Public IP:** `https://<your-ip>.sslip.io`
- **Localhost:** `http://localhost`

Login with the credentials from the installer.

### Create users

In Synkronus Portal:
1. **Settings** → **Users**
2. Click **+ Add User**
3. Enter username, password, and permissions

### Verify the server

```bash
# Check if server is running
curl https://myserver.com/health
# Response: "OK"
```

---

## What you did

You installed a complete Synkronus server with PostgreSQL and automatic HTTPS, signed in to the Portal and created a user. Formulus and ODE Desktop can now connect to it. To install without the installer, try it in Codespaces, or find where the data is stored, see [Install Synkronus Server](/docs/getting-started/installation/installing-synkronus).

## Upgrading

To move to a newer version, see [Upgrade Synkronus](/docs/guides/upgrade-synkronus).

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Certificate error on first boot | Wait 1-2 minutes for Let's Encrypt validation. Restart Caddy: `podman restart synkronus_caddy` |
| Can't connect to server | Verify stack is running: `podman compose ps` |
| Database won't start | Check disk space and container logs: `podman logs db` |
| Lost attachments | Use `backup-attachments.sh` before recreating containers |

---

## Next steps

1. **[Build a custom app](../guides/building-custom-apps.md)** — Create your first data collection app
2. **[Install Formulus](./installation/installing-formulus.md)** — Get the mobile app
3. **Configure mobile nodes** — Set up offline sync
4. **Join the community** — [forum.opendataensemble.org](https://forum.opendataensemble.org)

---

## Reference

- **[Repository](https://github.com/OpenDataEnsemble/synkronus-quickstart)** — Source code and utilities
- **[Synkronus Server API](../reference/synkronus-server.md)** — Full API reference
- **[Configuration](../reference/configuration/server.md)** — Server settings
- **[Forum](https://forum.opendataensemble.org)** — Community support

---

**Ready to sync data?** 🚀
