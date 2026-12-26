# BlocRA web app for the one-command demo (blocra-full-orbit).
# Built with Node, served by nginx: static files, the single-page fallback,
# and /api + /uploads proxied to BACKEND_PROXY_TARGET (the backend service).
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npx vite build

FROM nginx:1.29-alpine
ENV BACKEND_PROXY_TARGET=http://backend:5000
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
