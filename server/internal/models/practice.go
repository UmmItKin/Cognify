package models

import "time"

type PracticeSource struct {
	ID       string `json:"id" bson:"id"`
	Name     string `json:"name" bson:"name"`
	Content  string `json:"content" bson:"content"`
	Selected bool   `json:"selected" bson:"selected"`
}

type PracticeMessage struct {
	Role    string `json:"role" bson:"role"`
	Content string `json:"content" bson:"content"`
}

type PracticeWorkspace struct {
	UserID       string            `json:"user_id" bson:"_id"`
	Sources      []PracticeSource  `json:"sources" bson:"sources"`
	Messages     []PracticeMessage `json:"messages" bson:"messages"`
	SelectedLang string            `json:"selected_lang" bson:"selected_lang"`
	Code         string            `json:"code" bson:"code"`
	GuideCount   int               `json:"guide_count" bson:"guide_count"`
	UpdatedAt    time.Time         `json:"updated_at" bson:"updated_at"`
}
