# Build the frontend bundle
FROM node:22-slim AS ui-builder
WORKDIR /app/parcels-ui

COPY parcels-ui/package.json parcels-ui/package-lock.json ./
RUN npm ci

COPY parcels-ui/ ./
RUN npm run build

# Build the release binary
FROM rust:slim-bookworm AS builder
WORKDIR /app

# Copy workspace manifests and source code
COPY Cargo.toml Cargo.lock ./
COPY parcels-core ./parcels-core
COPY parcels-cli ./parcels-cli
COPY parcels-server ./parcels-server

# Build only the server binary in release mode
RUN cargo build --release -p parcels-server

# Create a tiny runtime image
FROM debian:bookworm-slim
WORKDIR /data

# Copy the compiled binary and the UI bundle from the builder stages
COPY --from=builder /app/target/release/parcels-server /usr/local/bin/parcels-server
COPY --from=ui-builder /app/parcels-ui/dist /app/parcels-ui/dist

# Listen on all interfaces so the port can be published
ENV HOST=0.0.0.0

# Expose the port and run the server
EXPOSE 3000
CMD ["parcels-server"]
