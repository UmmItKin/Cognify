package models

import (
	"time"

	"github.com/go-playground/validator/v10"
)

// Validate is a shared validator instance
var Validate = validator.New()

// User represents a user in the database
type User struct {
	ID           string     `json:"id" bson:"_id"`
	Email        string     `json:"email" bson:"email" validate:"required,email"`
	PasswordHash string     `json:"-" bson:"password_hash"` // Never expose in JSON
	DisplayName  string     `json:"display_name" bson:"display_name" validate:"max=100"`
	IsAdmin      bool       `json:"is_admin" bson:"is_admin"`
	IsSuperAdmin bool       `json:"is_super_admin" bson:"is_super_admin"`
	PromotedBy   *string    `json:"promoted_by,omitempty" bson:"promoted_by,omitempty"`
	PromotedAt   *time.Time `json:"promoted_at,omitempty" bson:"promoted_at,omitempty"`
	CreatedAt    time.Time  `json:"created_at" bson:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at" bson:"updated_at"`
}

// UserSetting represents a user's API settings
type UserSetting struct {
	ID              string    `json:"id"`
	UserID          string    `json:"user_id"`
	Provider        string    `json:"provider" validate:"required,oneof=grok perplexity gemini"`
	EncryptedAPIKey string    `json:"-"` // Never expose in JSON
	Model           string    `json:"model"`
	Priority        int       `json:"priority"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

// RegisterRequest represents registration payload
type RegisterRequest struct {
	Email       string `json:"email" validate:"required,email"`
	Password    string `json:"password" validate:"required,min=8"`
	DisplayName string `json:"display_name" validate:"max=100"`
	InviteCode  string `json:"invite_code" validate:"required,min=4"`
}

// LoginRequest represents login payload
type LoginRequest struct {
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required"`
}

// AuthResponse represents authentication response
type AuthResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}
