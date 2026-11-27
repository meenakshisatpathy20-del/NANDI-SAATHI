FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data UPLOAD_DIR=/data/uploads
EXPOSE 8787
CMD ["npm", "start"]
