FROM oven/bun:1.4-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json start.sh ./
COPY src src
COPY public public
COPY data data
ENV PORT=8080 TRUST_PROXY=fly DATA_DIR=/data/costbasis WORK_DIR=/data/work
EXPOSE 8080
CMD ["./start.sh"]
