# Interface Angular, construite à part : ses outils ne vont pas dans l'image finale.
FROM node:24-bookworm-slim AS interface
WORKDIR /src
COPY public ./public
COPY desktop-ui ./desktop-ui
RUN npm ci --prefix desktop-ui --no-audit --no-fund && NG_CLI_ANALYTICS=false npm run build --prefix desktop-ui

FROM node:24-bookworm-slim
# JobPilot n'installe rien au démarrage : npm, yarn et leurs dépendances vulnérables sont retirés.
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production JOBPILOT_CONTAINER=1 JOBPILOT_BIND=0.0.0.0 JOBPILOT_DATA=/data PORT=4375
COPY --chown=node:node package.json server.mjs ./
COPY --chown=node:node lib ./lib
COPY --chown=node:node server ./server
COPY --chown=node:node public ./public
COPY --chown=node:node mobile ./mobile
COPY --chown=node:node --from=interface /src/desktop-ui/dist ./desktop-ui/dist
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node docs ./docs
COPY --chown=node:node *.md ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4375 9464
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:4375/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.mjs"]
