package models

import "time"

// InviteCode represents an invite code in the database
type InviteCode struct {
	ID          string    `json:"id" bson:"_id"`
	CodeHash    string    `json:"-" bson:"code_hash"` // Never expose hash
	CodeHint    string    `json:"code_hint" bson:"code_hint"` // First 3 chars + *** for identification
	Description string    `json:"description" bson:"description"`
	MaxUses     int       `json:"max_uses" bson:"max_uses"` // 0 = unlimited
	CurrentUses int       `json:"current_uses" bson:"current_uses"`
	IsActive    bool      `json:"is_active" bson:"is_active"`
	CreatedBy   *string   `json:"created_by,omitempty" bson:"created_by,omitempty"`
	CreatedAt   time.Time `json:"created_at" bson:"created_at"`
	UpdatedAt   time.Time `json:"updated_at" bson:"updated_at"`
}

// InviteCodeUsage tracks which user used which invite code
type InviteCodeUsage struct {
	ID           string    `json:"id" bson:"_id"`
	InviteCodeID string    `json:"invite_code_id" bson:"invite_code_id"`
	UserID       string    `json:"user_id" bson:"user_id"`
	UsedAt       time.Time `json:"used_at" bson:"used_at"`
}

// CreateInviteCodeRequest represents request to create an invite code
type CreateInviteCodeRequest struct {
	Code        string `json:"code" validate:"required,min=4,max=50"`
	Description string `json:"description" validate:"max=255"`
	MaxUses     int    `json:"max_uses" validate:"gte=0"` // 0 = unlimited
}

// UpdateInviteCodeRequest represents request to update an invite code
type UpdateInviteCodeRequest struct {
	Code        *string `json:"code,omitempty" validate:"omitempty,min=4,max=50"`
	Description *string `json:"description,omitempty" validate:"omitempty,max=255"`
	MaxUses     *int    `json:"max_uses,omitempty" validate:"omitempty,gte=0"`
	IsActive    *bool   `json:"is_active,omitempty"`
}

// InviteCodeResponse represents invite code response (with masked code info)
type InviteCodeResponse struct {
	ID          string    `json:"id"`
	CodeHint    string    `json:"code_hint"` // e.g. "WEL***"
	Description string    `json:"description"`
	MaxUses     int       `json:"max_uses"`
	CurrentUses int       `json:"current_uses"`
	IsActive    bool      `json:"is_active"`
	CreatedAt   time.Time `json:"created_at"`
}

// InviteCodeWithCode is returned only when creating a new code
type InviteCodeWithCode struct {
	InviteCodeResponse
	Code string `json:"code"` // Only shown on creation
}
