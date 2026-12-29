#!/usr/bin/env bash
# ==============================================================================
# Script de Instalación y Despliegue en Producción Linux (Servidor Totem DMZ CMDS)
# Proyecto: Sistema Corporativo CDP-2027 (CGR IN4/2026) — CMDS Antofagasta
# Servidor Destino: Servidor Linux Totem (totem.cmds.cl / 200.29.191.72)
# Ruta en Disco: /var/www/cdp-2027-cmds
# Base de Datos Principal: PostgreSQL Centralizado CMDS (192.168.30.47:5432 / bd_cdp_cmds)
# Puerto de Aplicación: 3010 | Proceso PM2: cdp-2027-cmds
# ==============================================================================

set -e

APP_DIR="/var/www/cdp-2027-cmds"
REPO_URL="https://github.com/Rulman75/cdp-2027-cmds.git"
PM2_NAME="cdp-2027-cmds"
PORT="3010"
DOMAIN_NAMES="cdp.cmds.cl cdp2027.cmds.cl"
APP_PUBLIC_URL="https://cdp.cmds.cl"

PG_CENTRAL_HOST="192.168.30.47"
PG_CENTRAL_PORT="5432"
PG_CENTRAL_USER="cmds_admin"
PG_CENTRAL_PASS="${PG_PASS:-}"
PG_CENTRAL_DB="bd_cdp_cmds"

echo "=================================================================="
echo "  Desplegando Sistema CDP-2027 CMDS ($(hostname))"
echo "=================================================================="

# 1. Clonar o actualizar el repositorio desde GitHub
if [ ! -d "$APP_DIR/.git" ]; then
  echo "[1/5] Clonando repositorio desde GitHub en $APP_DIR..."
  sudo mkdir -p "$APP_DIR"
  sudo chown -R "$USER":"$USER" "$APP_DIR"
  git clone "$REPO_URL" "$APP_DIR"
else
  echo "[1/5] Actualizando repositorio existente en $APP_DIR..."
  cd "$APP_DIR"
  git fetch origin
  git reset --hard origin/main
fi

# 2. Instalar dependencias del Backend
echo "[2/5] Instalando dependencias de Node.js en backend..."
cd "$APP_DIR/backend"
npm install --omit=dev

# 3. Verificar conectividad hacia el servidor PostgreSQL centralizado (192.168.30.47:5432)
echo "[3/5] Verificando conexión TCP hacia PostgreSQL ($PG_CENTRAL_HOST:$PG_CENTRAL_PORT)..."
PG_REACHABLE="false"
if timeout 4 bash -c "</dev/tcp/${PG_CENTRAL_HOST}/${PG_CENTRAL_PORT}" 2>/dev/null; then
  echo "  -> OK: Conectividad TCP confirmada hacia PostgreSQL Centralizado (${PG_CENTRAL_HOST}:${PG_CENTRAL_PORT})."
  PG_REACHABLE="true"
else
  echo "  -> AVISO: No se detectó alcance TCP directo a ${PG_CENTRAL_HOST}:${PG_CENTRAL_PORT}."
  echo "     El sistema operará en modo respaldo local JSON (backend/data/store.json) hasta abrir firewall DMZ -> LAN."
fi

# 4. Generar archivo backend/.env de producción si no existe
if [ ! -f "$APP_DIR/backend/.env" ]; then
  echo "[4/5] Generando archivo backend/.env de producción..."
  if [ "$PG_REACHABLE" = "true" ] && [ -z "$PG_CENTRAL_PASS" ]; then
    read -rsp "  Ingrese contraseña de PostgreSQL (${PG_CENTRAL_USER}@${PG_CENTRAL_HOST}): " PG_CENTRAL_PASS
    echo ""
  fi
  RANDOM_JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | xxd -p -c 64)
  cat <<EOF > "$APP_DIR/backend/.env"
PORT=${PORT}
JWT_SECRET=${RANDOM_JWT_SECRET}
APP_PUBLIC_URL=${APP_PUBLIC_URL}

PG_ENABLED=${PG_REACHABLE}
PGHOST=${PG_CENTRAL_HOST}
PGPORT=${PG_CENTRAL_PORT}
PGDATABASE=${PG_CENTRAL_DB}
PGUSER=${PG_CENTRAL_USER}
PGPASSWORD=${PG_CENTRAL_PASS}
PGSSL=false
EOF
  chmod 600 "$APP_DIR/backend/.env"
else
  echo "[4/5] Archivo backend/.env ya existe, conservando configuración actual."
  chmod 600 "$APP_DIR/backend/.env" || true
fi

# 5. Iniciar o reiniciar proceso en PM2, configurar Nginx y abrir puerto
echo "[5/5] Configurando proceso '$PM2_NAME' en PM2 (Puerto $PORT)..."
if pm2 describe "$PM2_NAME" > /dev/null 2>&1; then
  pm2 restart "$PM2_NAME" --update-env
else
  cd "$APP_DIR/backend"
  pm2 start server.js --name "$PM2_NAME"
fi
pm2 save

# Configurar VirtualHost en Nginx
if [ -d "/etc/nginx/conf.d" ]; then
  NGINX_CONF="/etc/nginx/conf.d/cdp-2027-cmds.conf"
  echo "Configurando VirtualHost Nginx en ${NGINX_CONF} (${DOMAIN_NAMES})..."
  sudo tee "${NGINX_CONF}" > /dev/null <<EOF
server {
    listen 80;
    server_name ${DOMAIN_NAMES};

    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
    }
}
EOF
  sudo nginx -t && sudo systemctl reload nginx || true
fi

if command -v ufw > /dev/null 2>&1; then
  sudo ufw allow ${PORT}/tcp > /dev/null 2>&1 || true
elif command -v firewall-cmd > /dev/null 2>&1; then
  sudo firewall-cmd --permanent --add-port=${PORT}/tcp > /dev/null 2>&1 || true
  sudo firewall-cmd --reload > /dev/null 2>&1 || true
fi

echo "=================================================================="
echo "  ✅ CDP-2027 CMDS desplegado en puerto ${PORT} (PM2: ${PM2_NAME})"
echo "  -> Verificar salud: curl http://127.0.0.1:${PORT}/api/health"
echo "  -> Para HTTPS con Certbot: sudo certbot --nginx -d cdp.cmds.cl"
echo "=================================================================="
