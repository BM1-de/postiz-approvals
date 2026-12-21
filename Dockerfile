FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.mjs team.mjs groups.js review.js LICENSE ./
ENV NODE_ENV=production TZ=UTC LISTEN_HOST=0.0.0.0 TEAM_FILE=/run/secrets/team
USER node
EXPOSE 4191
CMD ["node", "server.mjs"]
