// Command api serves the chess engine over HTTP and WebSocket.
package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/OKmeray/chess-engine/internal/app"
	"github.com/OKmeray/chess-engine/internal/config"
	"github.com/OKmeray/chess-engine/internal/infrastructure/onnx"
	"github.com/joho/godotenv"
	"go.uber.org/zap"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}
}

// run serves until SIGINT or SIGTERM, then releases resources.
func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// Restore default signal handling once shutdown begins, so a second signal force-quits.
	context.AfterFunc(ctx, stop)

	// Logged once the logger exists; a missing .env is expected outside development.
	envErr := godotenv.Load()

	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load configuration: %w", err)
	}

	logger, err := newLogger(cfg.Server.Env)
	if err != nil {
		return fmt.Errorf("build logger: %w", err)
	}
	defer func() {
		_ = logger.Sync()
	}()

	switch {
	case errors.Is(envErr, os.ErrNotExist):
		logger.Info("no .env file found, falling back to environment variables")
	case envErr != nil:
		logger.Warnw("failed to load .env file, falling back to environment variables", "error", envErr)
	}

	destroyONNX, err := onnx.InitEnvironment(cfg.Engine.ONNXLibPath)
	if err != nil {
		return err
	}
	defer func() {
		if err := destroyONNX(); err != nil {
			logger.Errorw("failed to destroy ONNX environment", "error", err)
		}
	}()

	application, err := app.New(ctx, cfg, logger)
	if err != nil {
		return fmt.Errorf("initialize application: %w", err)
	}
	// Runs before the ONNX teardown: sessions must close first.
	defer func() {
		if err := application.Close(); err != nil {
			logger.Errorw("failed to release application resources", "error", err)
		}
	}()

	if err := application.Run(ctx); err != nil {
		return fmt.Errorf("run application: %w", err)
	}

	return nil
}

// newLogger returns a JSON logger in production and a human-readable console logger otherwise.
func newLogger(env config.Environment) (*zap.SugaredLogger, error) {
	build := zap.NewDevelopment
	if env == config.EnvProduction {
		build = zap.NewProduction
	}
	logger, err := build()
	if err != nil {
		return nil, err
	}
	return logger.Sugar(), nil
}
