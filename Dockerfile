# Build the release binary
FROM rust:slim AS builder
WORKDIR /app

# Copy workspace manifests and source code
COPY Cargo.toml Cargo.locl ./
COPY parcels-core ./parcels-core
COPY parcels-cli ./parcels-cli
COPY parcels-server ./parcels-server

# Build only the server binary in release mode
RUN cargo build --release -p parcels-server

# Create a tiny runtime image
FROM debian:bookworm-slim
WORKDIR /app

# Copy the compiled binary from the builder stage
COPY --from=builder /app/target/release/parcels-server /usr/local/bin/parcels-server

# Expose the API port and run the server
EXPOSE 3000
CMD ["parcels-server"]