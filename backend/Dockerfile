FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache dumb-init
COPY package.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p logs
EXPOSE 4000 4001
ENTRYPOINT ["dumb-init","--"]
CMD ["node","server.js"]
