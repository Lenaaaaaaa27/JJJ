FROM node:20-alpine

WORKDIR /app

COPY api/package.json ./api/package.json
RUN cd api && npm install --omit=dev

COPY api ./api
COPY web ./web

WORKDIR /app/api
EXPOSE 3000

CMD ["node", "src/index.js"]
