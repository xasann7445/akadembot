# Qurish konteksti: repozitoriy ildizi.
FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --include=dev --include-workspace-root -w @akadembot/shared -w @akadembot/web --no-audit --no-fund --fetch-retries=5 --fetch-retry-maxtimeout=60000

COPY packages/shared packages/shared
COPY apps/web apps/web

# /api proksi manzili BUILD paytida yoziladi: oʻzgarsa qayta build kerak.
ARG API_URL=http://api.railway.internal:4000
ENV API_URL=$API_URL
# Ochiq sayt manzili (canonical, sitemap): Railway oʻzgaruvchisi SITE_URL. BUILD paytida yoziladi.
ARG SITE_URL=
ENV SITE_URL=$SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @akadembot/shared && npm run build -w @akadembot/web

ENV NODE_ENV=production
WORKDIR /app/apps/web
CMD ["npm", "run", "start"]
