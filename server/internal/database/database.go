package database

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
)

//go:embed migrations/001_init.up.sql
var migration001 string

//go:embed migrations/002_flashcard_updates.up.sql
var migration002 string

//go:embed migrations/003_admin_role.up.sql
var migration003 string

//go:embed migrations/004_invite_codes.up.sql
var migration004 string

//go:embed migrations/005_system_settings.up.sql
var migration005 string

//go:embed migrations/006_super_admin.up.sql
var migration006 string

//go:embed migrations/007_admin_promoted_by.up.sql
var migration007 string

//go:embed migrations/008_exam_papers.up.sql
var migration008 string

//go:embed migrations/009_exam_questions_hint.up.sql
var migration009 string

//go:embed migrations/010_exam_stats.up.sql
var migration010 string

//go:embed migrations/011_cheatsheets.up.sql
var migration011 string

// DB holds the database connection pool
type DB struct {
	Pool  *pgxpool.Pool
	stdDB *sql.DB // Standard database/sql connection
}

// New creates a new database connection pool
func New(databaseURL string) (*DB, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("failed to parse database URL: %w", err)
	}

	// Configure connection pool
	config.MaxConns = 25
	config.MinConns = 5
	config.MaxConnLifetime = time.Hour
	config.MaxConnIdleTime = 30 * time.Minute
	config.HealthCheckPeriod = time.Minute

	// Create pool with timeout
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, fmt.Errorf("failed to create connection pool: %w", err)
	}

	// Test connection
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("failed to ping database: %w", err)
	}

	// Create standard database/sql connection from pgx pool
	stdDB := stdlib.OpenDBFromPool(pool)

	return &DB{Pool: pool, stdDB: stdDB}, nil
}

// Close closes the database connection pool
func (db *DB) Close() {
	if db.stdDB != nil {
		db.stdDB.Close()
	}
	if db.Pool != nil {
		db.Pool.Close()
	}
}

// StdDB returns the standard database/sql connection
func (db *DB) StdDB() *sql.DB {
	return db.stdDB
}

// Health checks if the database is healthy
func (db *DB) Health(ctx context.Context) error {
	return db.Pool.Ping(ctx)
}

// Migrate runs database migrations
func (db *DB) Migrate(ctx context.Context) error {
	migrations := []struct {
		name string
		sql  string
	}{
		{"001_init", migration001},
		{"002_flashcard_updates", migration002},
		{"003_admin_role", migration003},
		{"004_invite_codes", migration004},
		{"005_system_settings", migration005},
		{"006_super_admin", migration006},
		{"007_admin_promoted_by", migration007},
		{"008_exam_papers", migration008},
		{"009_exam_questions_hint", migration009},
		{"010_exam_stats", migration010},
		{"011_cheatsheets", migration011},
	}

	for _, m := range migrations {
		_, err := db.Pool.Exec(ctx, m.sql)
		if err != nil {
			return fmt.Errorf("failed to run migration %s: %w", m.name, err)
		}
	}
	return nil
}
