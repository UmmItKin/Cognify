package models

import (
	"time"

	"github.com/go-playground/validator/v10"
)

var Validate = validator.New()

type User struct {
	ID           string     `json:"id" bson:"_id"`
	Email        string     `json:"email" bson:"email" validate:"required,email"`
	PasswordHash string     `json:"-" bson:"password_hash"`
	DisplayName  string     `json:"display_name" bson:"display_name" validate:"max=100"`
	IsAdmin      bool       `json:"is_admin" bson:"is_admin"`
	IsSuperAdmin bool       `json:"is_super_admin" bson:"is_super_admin"`
	PromotedBy   *string    `json:"promoted_by,omitempty" bson:"promoted_by,omitempty"`
	PromotedAt   *time.Time `json:"promoted_at,omitempty" bson:"promoted_at,omitempty"`
	CreatedAt    time.Time  `json:"created_at" bson:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at" bson:"updated_at"`
}

type RegisterRequest struct {
	Email       string `json:"email" validate:"required,email"`
	Password    string `json:"password" validate:"required,min=8"`
	DisplayName string `json:"display_name" validate:"max=100"`
}

type LoginRequest struct {
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required"`
}

type AuthResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}
