FROM node:20

WORKDIR /app

# Create data directory for SQLite
RUN mkdir -p data

COPY package*.json ./
RUN npm install

COPY nest-cli.json tsconfig*.json ./
COPY src ./src/

RUN npm run build

EXPOSE 3001

CMD ["node", "dist/main.js"]
