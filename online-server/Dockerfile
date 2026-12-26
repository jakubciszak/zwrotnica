FROM node:24-alpine
WORKDIR /app
COPY levels.js countries.js international-locomotives.js locomotives.js campaigns.js country-map.js ./
COPY online-server/replay.cjs online-server/server.cjs online-server/google-auth.cjs online-server/cloud-campaign.cjs online-server/family-rooms.cjs online-server/attempts.cjs online-server/coop-rooms.cjs online-server/public-postcards.cjs online-server/publish-postcards.cjs ./online-server/
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production DB_PATH=/data/switchyard.db PORT=8080
EXPOSE 8080
CMD ["node","online-server/server.cjs"]
