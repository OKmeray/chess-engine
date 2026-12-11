# Build the API binary; onnxruntime_go requires cgo.
FROM golang:1.27.5-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# Download ONNX Runtime with the checksum-verified script used for local setup.
FROM debian:bookworm-slim AS onnxruntime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
COPY scripts/fetch-onnxruntime.sh /usr/local/bin/fetch-onnxruntime.sh
RUN bash /usr/local/bin/fetch-onnxruntime.sh /opt/onnxruntime/lib

# Minimal glibc runtime; official ONNX Runtime builds do not support musl/Alpine.
FROM debian:bookworm-slim
RUN useradd --system --uid 10001 app
WORKDIR /app
COPY --from=onnxruntime /opt/onnxruntime/lib/libonnxruntime.so /opt/onnxruntime/lib/libonnxruntime.so
COPY --from=build /out/api /usr/local/bin/api
ENV ONNX_LIB_PATH=/opt/onnxruntime/lib/libonnxruntime.so \
    ENV=production \
    PORT=8080
USER app
EXPOSE 8080
ENTRYPOINT ["api"]
