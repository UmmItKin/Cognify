package repository

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"

	"github.com/UmmItKin/cognify/server/internal/models"
)

// AdminStats represents dashboard statistics.
type AdminStats struct {
	TotalUsers      int `json:"total_users"`
	TotalFlashcards int `json:"total_flashcard_sets"`
	TotalCards      int `json:"total_cards"`
	UsersToday      int `json:"users_today"`
	UsersThisWeek   int `json:"users_this_week"`
	UsersThisMonth  int `json:"users_this_month"`
}

// UserSummary represents a user in the admin list.
type UserSummary struct {
	ID            string  `json:"id"`
	Email         string  `json:"email"`
	DisplayName   string  `json:"display_name"`
	IsAdmin       bool    `json:"is_admin"`
	IsSuperAdmin  bool    `json:"is_super_admin"`
	PromotedBy    *string `json:"promoted_by"`
	CreatedAt     string  `json:"created_at"`
	FlashcardSets int     `json:"flashcard_sets"`
	TotalCards    int     `json:"total_cards"`
}

// AdminRepository handles admin-related MongoDB operations.
type AdminRepository struct {
	users *mongo.Collection
	usage *mongo.Collection
}

// NewAdminRepository creates a new AdminRepository.
func NewAdminRepository(db *mongo.Database) *AdminRepository {
	return &AdminRepository{
		users: db.Collection("users"),
		usage: db.Collection("invite_code_usage"),
	}
}

// Stats retrieves dashboard statistics.
func (r *AdminRepository) Stats(ctx context.Context) (*AdminStats, error) {
	stats := &AdminStats{}

	total, err := r.users.CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, err
	}
	stats.TotalUsers = int(total)

	now := time.Now().UTC()
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	weekday := int(now.Weekday())
	if weekday == 0 {
		weekday = 7 // Monday-based week
	}
	startOfWeek := startOfDay.AddDate(0, 0, -(weekday - 1))
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)

	todayCount, err := r.users.CountDocuments(ctx, bson.M{"created_at": bson.M{"$gte": startOfDay}})
	if err != nil {
		return nil, err
	}
	stats.UsersToday = int(todayCount)

	weekCount, err := r.users.CountDocuments(ctx, bson.M{"created_at": bson.M{"$gte": startOfWeek}})
	if err != nil {
		return nil, err
	}
	stats.UsersThisWeek = int(weekCount)

	monthCount, err := r.users.CountDocuments(ctx, bson.M{"created_at": bson.M{"$gte": startOfMonth}})
	if err != nil {
		return nil, err
	}
	stats.UsersThisMonth = int(monthCount)

	return stats, nil
}

// Users retrieves paginated users sorted newest-first.
func (r *AdminRepository) Users(ctx context.Context, limit, offset int) ([]UserSummary, int, error) {
	total, err := r.users.CountDocuments(ctx, bson.M{})
	if err != nil {
		return nil, 0, err
	}

	opts := options.Find().
		SetSort(bson.D{{Key: "created_at", Value: -1}}).
		SetLimit(int64(limit)).
		SetSkip(int64(offset))

	cursor, err := r.users.Find(ctx, bson.M{}, opts)
	if err != nil {
		return nil, 0, err
	}
	defer cursor.Close(ctx)

	var users []UserSummary
	for cursor.Next(ctx) {
		var u models.User
		if err := cursor.Decode(&u); err != nil {
			return nil, 0, err
		}
		users = append(users, UserSummary{
			ID:           u.ID,
			Email:        u.Email,
			DisplayName:  u.DisplayName,
			IsAdmin:      u.IsAdmin,
			IsSuperAdmin: u.IsSuperAdmin,
			PromotedBy:   u.PromotedBy,
			CreatedAt:    u.CreatedAt.Format(time.RFC3339),
		})
	}
	if err := cursor.Err(); err != nil {
		return nil, 0, err
	}

	return users, int(total), nil
}

// DeleteUser deletes a user and their invite code usage records.
func (r *AdminRepository) DeleteUser(ctx context.Context, userID string) error {
	if _, err := r.usage.DeleteMany(ctx, bson.M{"user_id": userID}); err != nil {
		return err
	}
	_, err := r.users.DeleteOne(ctx, bson.M{"_id": userID})
	return err
}

// UpdateUserAdmin updates a user's admin status and tracks who promoted them.
func (r *AdminRepository) UpdateUserAdmin(ctx context.Context, userID string, isAdmin bool, promotedBy string) error {
	now := time.Now().UTC()
	var update bson.M
	if isAdmin {
		update = bson.M{
			"$set": bson.M{
				"is_admin":    true,
				"promoted_by": promotedBy,
				"promoted_at": now,
				"updated_at":  now,
			},
		}
	} else {
		update = bson.M{
			"$set": bson.M{
				"is_admin":   false,
				"updated_at": now,
			},
			"$unset": bson.M{
				"promoted_by": "",
				"promoted_at": "",
			},
		}
	}
	_, err := r.users.UpdateOne(ctx, bson.M{"_id": userID}, update)
	return err
}

// UserPermissions retrieves a user's admin, super_admin status and promoter.
func (r *AdminRepository) UserPermissions(ctx context.Context, userID string) (isAdmin bool, isSuperAdmin bool, promotedBy *string, err error) {
	var u models.User
	err = r.users.FindOne(ctx, bson.M{"_id": userID}).Decode(&u)
	if err != nil {
		return false, false, nil, err
	}
	return u.IsAdmin, u.IsSuperAdmin, u.PromotedBy, nil
}
