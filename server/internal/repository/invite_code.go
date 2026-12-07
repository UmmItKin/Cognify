package repository

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
	"golang.org/x/crypto/bcrypt"

	"github.com/UmmItKin/cognify/server/internal/models"
)

var (
	ErrInviteCodeNotFound  = errors.New("invite code not found")
	ErrInviteCodeInvalid   = errors.New("invalid invite code")
	ErrInviteCodeExhausted = errors.New("invite code has reached maximum uses")
	ErrInviteCodeInactive  = errors.New("invite code is no longer active")
	ErrInviteCodeExists    = errors.New("invite code already exists")
)

// InviteCodeRepository handles invite code operations in MongoDB.
type InviteCodeRepository struct {
	codes *mongo.Collection
	usage *mongo.Collection
}

// NewInviteCodeRepository creates a new InviteCodeRepository.
func NewInviteCodeRepository(db *mongo.Database) *InviteCodeRepository {
	return &InviteCodeRepository{
		codes: db.Collection("invite_codes"),
		usage: db.Collection("invite_code_usage"),
	}
}

func hashCode(code string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

func verifyCode(code, hash string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(code)) == nil
}

func generateCodeHint(code string) string {
	if len(code) <= 3 {
		return code + "***"
	}
	return code[:3] + "***"
}

// Create creates a new invite code.
func (r *InviteCodeRepository) Create(ctx context.Context, code, description string, maxUses int, createdBy *string) (*models.InviteCode, error) {
	codeHash, err := hashCode(code)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	inviteCode := &models.InviteCode{
		ID:          uuid.NewString(),
		CodeHash:    codeHash,
		CodeHint:    generateCodeHint(code),
		Description: description,
		MaxUses:     maxUses,
		CurrentUses: 0,
		IsActive:    true,
		CreatedBy:   createdBy,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	if _, err := r.codes.InsertOne(ctx, inviteCode); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			return nil, ErrInviteCodeExists
		}
		return nil, err
	}
	return inviteCode, nil
}

// ValidateAndUse validates an invite code, increments its usage atomically,
// and records the usage entry.
func (r *InviteCodeRepository) ValidateAndUse(ctx context.Context, code, userID string) (string, error) {
	cursor, err := r.codes.Find(ctx, bson.M{"is_active": true})
	if err != nil {
		return "", err
	}
	defer cursor.Close(ctx)

	var matched *models.InviteCode
	for cursor.Next(ctx) {
		var candidate models.InviteCode
		if err := cursor.Decode(&candidate); err != nil {
			continue
		}
		if verifyCode(code, candidate.CodeHash) {
			matched = &candidate
			break
		}
	}
	if err := cursor.Err(); err != nil {
		return "", err
	}
	if matched == nil {
		return "", ErrInviteCodeInvalid
	}
	if matched.MaxUses > 0 && matched.CurrentUses >= matched.MaxUses {
		return "", ErrInviteCodeExhausted
	}

	filter := bson.M{
		"_id":       matched.ID,
		"is_active": true,
		"$or": bson.A{
			bson.M{"max_uses": 0},
			bson.M{"$expr": bson.M{"$lt": bson.A{"$current_uses", "$max_uses"}}},
		},
	}
	update := bson.M{
		"$inc": bson.M{"current_uses": 1},
		"$set": bson.M{"updated_at": time.Now().UTC()},
	}
	res, err := r.codes.UpdateOne(ctx, filter, update)
	if err != nil {
		return "", err
	}
	if res.MatchedCount == 0 {
		return "", ErrInviteCodeExhausted
	}

	_, err = r.usage.InsertOne(ctx, models.InviteCodeUsage{
		ID:           uuid.NewString(),
		InviteCodeID: matched.ID,
		UserID:       userID,
		UsedAt:       time.Now().UTC(),
	})
	if err != nil {
		return "", err
	}

	return matched.ID, nil
}

// GetAll returns paginated invite codes sorted newest-first.
func (r *InviteCodeRepository) GetAll(ctx context.Context, limit, offset int) ([]models.InviteCode, int, error) {
	total64, err := r.codes.CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, 0, err
	}

	opts := options.Find().
		SetSort(bson.D{{Key: "created_at", Value: -1}}).
		SetLimit(int64(limit)).
		SetSkip(int64(offset))

	cursor, err := r.codes.Find(ctx, bson.M{}, opts)
	if err != nil {
		return nil, 0, err
	}
	defer cursor.Close(ctx)

	var codes []models.InviteCode
	if err := cursor.All(ctx, &codes); err != nil {
		return nil, 0, err
	}

	return codes, int(total64), nil
}

// GetByID returns a specific invite code.
func (r *InviteCodeRepository) GetByID(ctx context.Context, id string) (*models.InviteCode, error) {
	var code models.InviteCode
	err := r.codes.FindOne(ctx, bson.M{"_id": id}).Decode(&code)
	if err != nil {
		if errors.Is(err, mongo.ErrNoDocuments) {
			return nil, ErrInviteCodeNotFound
		}
		return nil, err
	}
	return &code, nil
}

// Update updates an invite code.
func (r *InviteCodeRepository) Update(ctx context.Context, id string, req *models.UpdateInviteCodeRequest) error {
	set := bson.M{}

	if req.Code != nil {
		codeHash, err := hashCode(*req.Code)
		if err != nil {
			return err
		}
		set["code_hash"] = codeHash
		set["code_hint"] = generateCodeHint(*req.Code)
	}
	if req.Description != nil {
		set["description"] = *req.Description
	}
	if req.MaxUses != nil {
		set["max_uses"] = *req.MaxUses
	}
	if req.IsActive != nil {
		set["is_active"] = *req.IsActive
	}

	if len(set) == 0 {
		return nil
	}
	set["updated_at"] = time.Now().UTC()

	res, err := r.codes.UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": set})
	if err != nil {
		return err
	}
	if res.MatchedCount == 0 {
		return ErrInviteCodeNotFound
	}
	return nil
}

// Delete deletes an invite code.
func (r *InviteCodeRepository) Delete(ctx context.Context, id string) error {
	res, err := r.codes.DeleteOne(ctx, bson.M{"_id": id})
	if err != nil {
		return err
	}
	if res.DeletedCount == 0 {
		return ErrInviteCodeNotFound
	}
	return nil
}

// CreateDefaultIfNone creates a default invite code if none exists.
func (r *InviteCodeRepository) CreateDefaultIfNone(ctx context.Context) error {
	count, err := r.codes.CountDocuments(ctx, bson.M{})
	if err != nil {
		return err
	}
	if count == 0 {
		_, err = r.Create(ctx, "WELCOME2025", "Default invite code", 0, nil)
		return err
	}
	return nil
}
