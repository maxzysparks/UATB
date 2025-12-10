FROM node:18-alpine

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

COPY package*.json ./

RUN npm install --omit=dev && npm cache clean --force

COPY --chown=nodejs:nodejs . .

USER nodejs

CMD ["node", "src/index.js"]
