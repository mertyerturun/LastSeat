FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY src/ src/
COPY --from=build /app/dist/ dist/
ENV HOST=0.0.0.0 DB_FILE=/data/cinema.sqlite
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD ["node","-e","fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","src/server.js"]
