FROM node:20-alpine
WORKDIR /app
COPY index.js .
EXPOSE 3002
HEALTHCHECK --interval=5s --timeout=3s --retries=5 CMD wget -qO- http://localhost:3002/health || exit 1
CMD ["node", "index.js"]
