FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3100
ENV PORT=3100
CMD ["node", "dist/index.js"]
