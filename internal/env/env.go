package env

import (
	"fmt"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"
)

// parseEnv parses the environment variable for key, returning fallback if unset or an error if malformed.
func parseEnv[T any](key string, fallback T, parser func(string) (T, error)) (T, error) {
	val, ok := os.LookupEnv(key)
	if !ok {
		return fallback, nil
	}

	parsed, err := parser(val)
	if err != nil {
		var zero T
		return zero, fmt.Errorf("env: invalid value %q for key %q: %w", val, key, err)
	}

	return parsed, nil
}

// GetString returns the string environment variable for key, or fallback if unset.
func GetString(key, fallback string) string {
	val, ok := os.LookupEnv(key)
	if !ok {
		return fallback
	}
	return val
}

// GetInt returns the integer environment variable for key, or fallback if unset.
func GetInt(key string, fallback int) (int, error) {
	return parseEnv(key, fallback, strconv.Atoi)
}

// GetDuration returns the time.Duration environment variable for key, or fallback if unset.
func GetDuration(key string, fallback time.Duration) (time.Duration, error) {
	return parseEnv(key, fallback, time.ParseDuration)
}

// GetStringSlice parses a comma-separated environment variable for key, or returns fallback if unset.
func GetStringSlice(key string, fallback []string) []string {
	val, ok := os.LookupEnv(key)
	if !ok {
		return slices.Clone(fallback)
	}
	parts := strings.Split(val, ",")
	res := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			res = append(res, trimmed)
		}
	}
	return res
}
