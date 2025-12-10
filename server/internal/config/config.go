package config

import (
	"os"
	"time"

	"github.com/joho/godotenv"
)

// Config holds all configuration for the server
type Config struct {
	Port          string
	Env           string
	DatabaseURL   string
	JWTSecret     string
	JWTExpiry     time.Duration
	EncryptionKey string
	CORSOrigins   string
}

// Load reads configuration from environment variables
func Load() (*Config, error) {
	// Load .env file in development
	_ = godotenv.Load()

	jwtExpiry := os.Getenv("JWT_EXPIRY")
	if jwtExpiry == "" {
		jwtExpiry = "24h"
	}

	expiry, err := time.ParseDuration(jwtExpiry)
	if err != nil {
		expiry = 24 * time.Hour
	}

	return &Config{
		Port:          getEnv("PORT", "8080"),
		Env:           getEnv("ENV", "development"),
		DatabaseURL:   getEnv("DATABASE_URL", "postgres://humanize:humanize_secret@localhost:5432/humanizeai?sslmode=disable"),
		JWTSecret:     getEnv("JWT_SECRET", "dev-secret-change-in-production"),
		JWTExpiry:     expiry,
		EncryptionKey: getEnv("ENCRYPTION_KEY", "dev-encryption-key-32-bytes!!"),
		CORSOrigins:   getEnv("CORS_ORIGINS", "http://localhost:4321"),
	}, nil
}

// IsDevelopment returns true if running in development mode
func (c *Config) IsDevelopment() bool {
	return c.Env == "development"
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
