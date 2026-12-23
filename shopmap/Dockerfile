FROM node:22-alpine
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
USER root
CMD ["node", "server.js"]
