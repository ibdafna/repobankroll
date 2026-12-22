FROM oven/bun:1.4-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock start.sh ./
RUN bun install --production --frozen-lockfile
COPY assets assets
COPY src src
COPY public public
COPY data data
ENV PORT=8080 TRUST_PROXY=fly DATA_DIR=/data/repobankroll WORK_DIR=/data/work
EXPOSE 8080
CMD ["./start.sh"]
