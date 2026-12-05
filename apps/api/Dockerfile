# Qurish konteksti: repozitoriy ildizi.
FROM node:22-bookworm-slim

# PDF uchun LibreOffice va shriftlar; openssl Prisma uchun.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
     libreoffice-writer libreoffice-impress \
     fonts-dejavu fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea \
     openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# Prisma CLI va TypeScript dev bogʻliqliklarda: migratsiya va build uchun kerak.
RUN npm ci --include=dev --include-workspace-root -w @akadembot/shared -w @akadembot/api --no-audit --no-fund --fetch-retries=5 --fetch-retry-maxtimeout=60000

COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @akadembot/shared && npm run build -w @akadembot/api

ENV NODE_ENV=production
WORKDIR /app/apps/api
# Har deployda avval migratsiyalar, keyin server.
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/index.js"]
