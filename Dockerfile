FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production JOBPILOT_CONTAINER=1 JOBPILOT_BIND=0.0.0.0 JOBPILOT_DATA=/data PORT=4375
COPY --chown=node:node package.json server.mjs ./
COPY --chown=node:node lib ./lib
COPY --chown=node:node server ./server
COPY --chown=node:node public ./public
COPY --chown=node:node mobile ./mobile
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node docs ./docs
COPY --chown=node:node *.md ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4375 9464
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:4375/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.mjs"]
