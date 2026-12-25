FROM oven/bun:1.4-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
# Git reads what visitors paste in, so it runs as a user who can write only to the copies and can't see the server's keys.
RUN useradd --system --no-create-home --shell /usr/sbin/nologin scan
WORKDIR /app
COPY package.json bun.lock start.sh ./
RUN bun install --production --frozen-lockfile
COPY assets assets
COPY src src
COPY public public
COPY data data
ENV NODE_ENV=production PORT=8080 TRUST_PROXY=fly DATA_DIR=/data/repobankroll WORK_DIR=/data/work SCAN_USER=scan
EXPOSE 8080
CMD ["./start.sh"]
