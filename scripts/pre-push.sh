#!/bin/sh
set -e

# Next.js production build refuses a leftover NODE_ENV=development from the shell.
export NODE_ENV=production

echo "pre-push: building database, engines, api, and web…"
npm run build -w @mk/database
npm run build -w @mk/matrix-engine
npm run build -w @mk/experience-engine
npm run build -w @mk/ikigai-engine
npm run build -w @mk/api
npm run build -w @mk/web
echo "pre-push: all builds passed."
