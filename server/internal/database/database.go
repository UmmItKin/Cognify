package database

import (
	"context"
	"fmt"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

// DB holds the MongoDB client and target database handle.
type DB struct {
	Client   *mongo.Client
	Database *mongo.Database
}

// New connects to MongoDB and verifies connectivity with a ping.
func New(uri, dbName string) (*DB, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	client, err := mongo.Connect(options.Client().ApplyURI(uri))
	if err != nil {
		return nil, fmt.Errorf("failed to connect to mongodb: %w", err)
	}

	if err := client.Ping(ctx, nil); err != nil {
		_ = client.Disconnect(ctx)
		return nil, fmt.Errorf("failed to ping mongodb: %w", err)
	}

	return &DB{
		Client:   client,
		Database: client.Database(dbName),
	}, nil
}

// Close disconnects the MongoDB client.
func (db *DB) Close() {
	if db.Client != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = db.Client.Disconnect(ctx)
	}
}

// Health checks if MongoDB is reachable.
func (db *DB) Health(ctx context.Context) error {
	return db.Client.Ping(ctx, nil)
}

// EnsureIndexes creates required unique and lookup indexes idempotently.
func (db *DB) EnsureIndexes(ctx context.Context) error {
	if _, err := db.Database.Collection("users").Indexes().CreateMany(ctx, []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "email", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: bson.D{{Key: "created_at", Value: -1}},
		},
	}); err != nil {
		return fmt.Errorf("failed to create users indexes: %w", err)
	}

	if _, err := db.Database.Collection("invite_codes").Indexes().CreateMany(ctx, []mongo.IndexModel{
		{
			Keys:    bson.D{{Key: "code_hash", Value: 1}},
			Options: options.Index().SetUnique(true),
		},
		{
			Keys: bson.D{{Key: "is_active", Value: 1}},
		},
	}); err != nil {
		return fmt.Errorf("failed to create invite_codes indexes: %w", err)
	}

	if _, err := db.Database.Collection("invite_code_usage").Indexes().CreateMany(ctx, []mongo.IndexModel{
		{Keys: bson.D{{Key: "user_id", Value: 1}}},
		{Keys: bson.D{{Key: "invite_code_id", Value: 1}}},
	}); err != nil {
		return fmt.Errorf("failed to create invite_code_usage indexes: %w", err)
	}

	if _, err := db.Database.Collection("system_settings").Indexes().CreateOne(ctx, mongo.IndexModel{
		Keys:    bson.D{{Key: "key", Value: 1}},
		Options: options.Index().SetUnique(true),
	}); err != nil {
		return fmt.Errorf("failed to create system_settings indexes: %w", err)
	}

	return nil
}
