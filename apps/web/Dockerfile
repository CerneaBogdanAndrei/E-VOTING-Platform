# Aplicația web (panoul comisiei + pagina publică), servită static de nginx.
FROM node:22-alpine AS build
WORKDIR /repo
COPY . .
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN npm ci -w @evoting/crypto -w @evoting/api -w @evoting/web --include-workspace-root \
 && npm run build -w @evoting/crypto -w @evoting/api -w @evoting/web

FROM nginx:1.27-alpine
# nginx.conf e un șablon: la pornire, ${CSP_CONNECT_SRC} se înlocuiește din mediu (gol = API-ul pe același server)
ENV CSP_CONNECT_SRC=""
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
