package env_test

import (
	"reflect"
	"testing"
	"time"

	"github.com/OKmeray/chess-engine/internal/env"
)

func TestGetString(t *testing.T) {
	tests := []struct {
		name     string
		envVal   string
		setEnv   bool
		fallback string
		want     string
	}{
		{
			name:     "returns fallback when unset",
			fallback: "default_val",
			want:     "default_val",
		},
		{
			name:     "returns env value when set",
			envVal:   "custom_val",
			setEnv:   true,
			fallback: "default_val",
			want:     "custom_val",
		},
		{
			name:     "returns empty string when explicitly set empty",
			envVal:   "",
			setEnv:   true,
			fallback: "default_val",
			want:     "",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			const key = "TEST_ENV_STRING"
			if tt.setEnv {
				t.Setenv(key, tt.envVal)
			}

			got := env.GetString(key, tt.fallback)
			if got != tt.want {
				t.Errorf("GetString(%q) = %q, want %q", key, got, tt.want)
			}
		})
	}
}

func TestGetInt(t *testing.T) {
	tests := []struct {
		name     string
		envVal   string
		setEnv   bool
		fallback int
		want     int
		wantErr  bool
	}{
		{
			name:     "returns fallback when unset",
			fallback: 21,
			want:     21,
		},
		{
			name:     "returns parsed positive int",
			envVal:   "100",
			setEnv:   true,
			fallback: 21,
			want:     100,
		},
		{
			name:     "returns parsed zero",
			envVal:   "0",
			setEnv:   true,
			fallback: 21,
			want:     0,
		},
		{
			name:     "returns parsed negative int",
			envVal:   "-5",
			setEnv:   true,
			fallback: 21,
			want:     -5,
		},
		{
			name:     "returns error on invalid int",
			envVal:   "not_a_number",
			setEnv:   true,
			fallback: 21,
			wantErr:  true,
		},
		{
			name:     "returns error on empty string",
			envVal:   "",
			setEnv:   true,
			fallback: 21,
			wantErr:  true,
		},
		{
			name:     "returns error on float string",
			envVal:   "12.34",
			setEnv:   true,
			fallback: 21,
			wantErr:  true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			const key = "TEST_ENV_INT"
			if tt.setEnv {
				t.Setenv(key, tt.envVal)
			}

			got, err := env.GetInt(key, tt.fallback)
			if tt.wantErr {
				if err == nil {
					t.Errorf("GetInt(%q) error = %v, wantErr %v", key, err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("GetInt(%q): unexpected error: %v", key, err)
			}
			if got != tt.want {
				t.Errorf("GetInt(%q) = %d, want %d", key, got, tt.want)
			}
		})
	}
}

func TestGetDuration(t *testing.T) {
	tests := []struct {
		name     string
		envVal   string
		setEnv   bool
		fallback time.Duration
		want     time.Duration
		wantErr  bool
	}{
		{
			name:     "returns fallback when unset",
			fallback: 5 * time.Second,
			want:     5 * time.Second,
		},
		{
			name:     "returns parsed duration",
			envVal:   "10s",
			setEnv:   true,
			fallback: time.Second,
			want:     10 * time.Second,
		},
		{
			name:     "returns parsed compound duration",
			envVal:   "1m30s",
			setEnv:   true,
			fallback: time.Second,
			want:     90 * time.Second,
		},
		{
			name:     "returns parsed zero duration",
			envVal:   "0s",
			setEnv:   true,
			fallback: time.Second,
			want:     0,
		},
		{
			name:     "returns error on invalid duration",
			envVal:   "invalid_duration",
			setEnv:   true,
			fallback: time.Second,
			wantErr:  true,
		},
		{
			name:     "returns error on missing unit",
			envVal:   "10",
			setEnv:   true,
			fallback: time.Second,
			wantErr:  true,
		},
		{
			name:     "returns error on empty string",
			envVal:   "",
			setEnv:   true,
			fallback: time.Second,
			wantErr:  true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			const key = "TEST_ENV_DUR"
			if tt.setEnv {
				t.Setenv(key, tt.envVal)
			}

			got, err := env.GetDuration(key, tt.fallback)
			if tt.wantErr {
				if err == nil {
					t.Errorf("GetDuration(%q) error = %v, wantErr %v", key, err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("GetDuration(%q): unexpected error: %v", key, err)
			}
			if got != tt.want {
				t.Errorf("GetDuration(%q) = %v, want %v", key, got, tt.want)
			}
		})
	}
}

func TestGetStringSlice(t *testing.T) {
	tests := []struct {
		name     string
		envVal   string
		setEnv   bool
		fallback []string
		want     []string
	}{
		{
			name:     "returns fallback clone when unset",
			fallback: []string{"a", "b"},
			want:     []string{"a", "b"},
		},
		{
			name:     "returns nil when unset with nil fallback",
			fallback: nil,
			want:     nil,
		},
		{
			name:     "parses single value",
			envVal:   "localhost:*",
			setEnv:   true,
			fallback: []string{"a"},
			want:     []string{"localhost:*"},
		},
		{
			name:     "parses comma separated values and trims whitespace",
			envVal:   " localhost:* , 127.0.0.1:* ,, example.com ",
			setEnv:   true,
			fallback: nil,
			want:     []string{"localhost:*", "127.0.0.1:*", "example.com"},
		},
		{
			name:     "ignores leading and trailing commas",
			envVal:   ",a,b,",
			setEnv:   true,
			fallback: []string{"fallback"},
			want:     []string{"a", "b"},
		},
		{
			name:     "returns empty slice when explicitly set empty",
			envVal:   "",
			setEnv:   true,
			fallback: []string{"fallback"},
			want:     []string{},
		},
		{
			name:     "returns empty slice when only commas and spaces",
			envVal:   " , , ",
			setEnv:   true,
			fallback: []string{"fallback"},
			want:     []string{},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			const key = "TEST_ENV_SLICE"
			if tt.setEnv {
				t.Setenv(key, tt.envVal)
			}

			got := env.GetStringSlice(key, tt.fallback)
			if !reflect.DeepEqual(got, tt.want) {
				t.Errorf("GetStringSlice(%q) = %#v, want %#v", key, got, tt.want)
			}
		})
	}

	t.Run("does not alias fallback slice", func(t *testing.T) {
		const key = "UNSET_SLICE_ALIAS"
		fallback := []string{"a", "b"}

		got := env.GetStringSlice(key, fallback)
		fallback[0] = "mutated"

		if got[0] != "a" {
			t.Errorf("GetStringSlice(%q)[0] = %q, want %q", key, got[0], "a")
		}
	})
}
