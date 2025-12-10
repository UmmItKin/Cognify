package repository

import (
	"context"
	"database/sql"

	"github.com/UmmItKin/humanizeAI/server/internal/models"
)

// SystemSettingRepository handles system settings database operations
type SystemSettingRepository struct {
	db *sql.DB
}

// NewSystemSettingRepository creates a new system setting repository
func NewSystemSettingRepository(db *sql.DB) *SystemSettingRepository {
	return &SystemSettingRepository{db: db}
}

// Get retrieves a setting by key
func (r *SystemSettingRepository) Get(ctx context.Context, key string) (*models.SystemSetting, error) {
	query := `
		SELECT id, key, value, description, updated_by, created_at, updated_at
		FROM system_settings
		WHERE key = $1`

	var setting models.SystemSetting
	err := r.db.QueryRowContext(ctx, query, key).Scan(
		&setting.ID,
		&setting.Key,
		&setting.Value,
		&setting.Description,
		&setting.UpdatedBy,
		&setting.CreatedAt,
		&setting.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil // Not found is not an error
	}
	if err != nil {
		return nil, err
	}

	return &setting, nil
}

// GetValue retrieves just the value by key (convenience method)
func (r *SystemSettingRepository) GetValue(ctx context.Context, key string) (string, error) {
	var value string
	err := r.db.QueryRowContext(ctx, "SELECT value FROM system_settings WHERE key = $1", key).Scan(&value)
	if err == sql.ErrNoRows {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return value, nil
}

// Set creates or updates a setting
func (r *SystemSettingRepository) Set(ctx context.Context, key, value, description string, updatedBy *string) error {
	query := `
		INSERT INTO system_settings (key, value, description, updated_by)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (key) DO UPDATE SET
			value = EXCLUDED.value,
			description = EXCLUDED.description,
			updated_by = EXCLUDED.updated_by,
			updated_at = NOW()`

	_, err := r.db.ExecContext(ctx, query, key, value, description, updatedBy)
	return err
}

// Delete removes a setting
func (r *SystemSettingRepository) Delete(ctx context.Context, key string) error {
	_, err := r.db.ExecContext(ctx, "DELETE FROM system_settings WHERE key = $1", key)
	return err
}

// GetAll retrieves all settings (for admin)
func (r *SystemSettingRepository) GetAll(ctx context.Context) ([]models.SystemSetting, error) {
	query := `
		SELECT id, key, value, description, updated_by, created_at, updated_at
		FROM system_settings
		ORDER BY key`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var settings []models.SystemSetting
	for rows.Next() {
		var setting models.SystemSetting
		err := rows.Scan(
			&setting.ID,
			&setting.Key,
			&setting.Value,
			&setting.Description,
			&setting.UpdatedBy,
			&setting.CreatedAt,
			&setting.UpdatedAt,
		)
		if err != nil {
			return nil, err
		}
		settings = append(settings, setting)
	}

	return settings, nil
}

// GetMultiple retrieves multiple settings by keys
func (r *SystemSettingRepository) GetMultiple(ctx context.Context, keys []string) (map[string]string, error) {
	if len(keys) == 0 {
		return map[string]string{}, nil
	}

	// Build query with placeholders
	query := "SELECT key, value FROM system_settings WHERE key = ANY($1)"
	
	rows, err := r.db.QueryContext(ctx, query, keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := make(map[string]string)
	for rows.Next() {
		var key, value string
		if err := rows.Scan(&key, &value); err != nil {
			return nil, err
		}
		result[key] = value
	}

	return result, nil
}

// GetLLMConfig retrieves the LLM configuration for the active provider
func (r *SystemSettingRepository) GetLLMConfig(ctx context.Context) (provider string, apiKey string, model string, baseURL string, err error) {
	// Get active provider
	provider, err = r.GetValue(ctx, models.SettingKeyActiveLLMProvider)
	if err != nil {
		return "", "", "", "", err
	}
	if provider == "" {
		provider = "grok" // Default
	}

	// Get API key and model based on provider
	switch provider {
	case "grok":
		apiKey, _ = r.GetValue(ctx, models.SettingKeyGrokAPIKey)
		model, _ = r.GetValue(ctx, models.SettingKeyGrokModel)
		baseURL = "https://api.x.ai/v1"
		if model == "" {
			model = "grok-3-latest"
		}
	case "openai":
		apiKey, _ = r.GetValue(ctx, models.SettingKeyOpenAIAPIKey)
		model, _ = r.GetValue(ctx, models.SettingKeyOpenAIModel)
		baseURL, _ = r.GetValue(ctx, models.SettingKeyOpenAIBaseURL)
		if baseURL == "" {
			baseURL = "https://api.openai.com/v1"
		}
		if model == "" {
			model = "gpt-4o"
		}
	case "deepseek":
		apiKey, _ = r.GetValue(ctx, models.SettingKeyDeepSeekAPIKey)
		model, _ = r.GetValue(ctx, models.SettingKeyDeepSeekModel)
		baseURL = "https://api.deepseek.com/v1"
		if model == "" {
			model = "deepseek-chat"
		}
	case "perplexity":
		apiKey, _ = r.GetValue(ctx, models.SettingKeyPerplexityAPIKey)
		model, _ = r.GetValue(ctx, models.SettingKeyPerplexityModel)
		baseURL = "https://api.perplexity.ai"
		if model == "" {
			model = "sonar"
		}
	}

	return provider, apiKey, model, baseURL, nil
}
