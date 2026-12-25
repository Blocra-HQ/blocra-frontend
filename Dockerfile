# BlocRA web app for the one-command demo (blocra-full-orbit): a production
# build served by vite preview, which proxies /api to BACKEND_PROXY_TARGET.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npx vite build
ENV BACKEND_PROXY_TARGET=http://backend:5000
EXPOSE 8080
CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "8080", "--strictPort"]
