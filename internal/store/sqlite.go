package store

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
	_ "modernc.org/sqlite"

	"github.com/UmmItKin/cognify/internal/acp"
)

type HistoryEntry struct {
	ID         string          `json:"id"`
	Mode       string          `json:"mode"`
	InputText  string          `json:"input_text"`
	OutputText string          `json:"output_text"`
	Usage      *acp.UsageStats `json:"usage,omitempty"`
	CreatedAt  string          `json:"created_at"`
}

type PracticeSource struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Content  string `json:"content"`
	Selected bool   `json:"selected"`
}

type PracticeMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type PracticeWorkspace struct {
	Sources      []PracticeSource  `json:"sources"`
	Messages     []PracticeMessage `json:"messages"`
	SelectedLang string            `json:"selected_lang"`
	Code         string            `json:"code"`
	GuideCount   int               `json:"guide_count"`
}

type SQLiteStore struct {
	db *sql.DB
}

func Open() (*SQLiteStore, error) {
	baseDir := os.Getenv("XDG_DATA_HOME")
	if baseDir == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return nil, err
		}
		baseDir = filepath.Join(home, ".local", "share")
	}
	dir := filepath.Join(baseDir, "cognify")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}

	dbPath := filepath.Join(dir, "cognify.db")
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;`); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("configure sqlite: %w", err)
	}

	schema := `
	CREATE TABLE IF NOT EXISTS history (
		id TEXT PRIMARY KEY,
		mode TEXT NOT NULL,
		input_text TEXT NOT NULL,
		output_text TEXT NOT NULL,
		usage_json TEXT,
		created_at TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_history_created ON history(created_at DESC);

	CREATE TABLE IF NOT EXISTS workspace (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL DEFAULT 'Untitled Notebook',
		sources_json TEXT NOT NULL,
		messages_json TEXT NOT NULL,
		selected_lang TEXT NOT NULL,
		code TEXT NOT NULL,
		guide_count INTEGER NOT NULL DEFAULT 0,
		updated_at TEXT NOT NULL
	);`
	if _, err := db.Exec(schema); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("init schema: %w", err)
	}
	_, _ = db.Exec(`ALTER TABLE workspace ADD COLUMN title TEXT NOT NULL DEFAULT 'Untitled Notebook'`)
	return &SQLiteStore{db: db}, nil
}

func (s *SQLiteStore) Close() error {
	if s.db != nil {
		return s.db.Close()
	}
	return nil
}

func (s *SQLiteStore) AddHistory(mode, inputText, outputText string, usage *acp.UsageStats) error {
	var usageJSON string
	if usage != nil {
		if b, err := json.Marshal(usage); err == nil {
			usageJSON = string(b)
		}
	}
	_, err := s.db.Exec(
		`INSERT INTO history (id, mode, input_text, output_text, usage_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		uuid.NewString(),
		mode,
		inputText,
		outputText,
		usageJSON,
		time.Now().UTC().Format(time.RFC3339),
	)
	return err
}

func (s *SQLiteStore) ListHistory(limit int) ([]HistoryEntry, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := s.db.Query(
		`SELECT id, mode, input_text, output_text, usage_json, created_at FROM history ORDER BY created_at DESC LIMIT ?`,
		limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []HistoryEntry{}
	for rows.Next() {
		var e HistoryEntry
		var usageStr sql.NullString
		if err := rows.Scan(&e.ID, &e.Mode, &e.InputText, &e.OutputText, &usageStr, &e.CreatedAt); err != nil {
			return nil, err
		}
		if usageStr.Valid && usageStr.String != "" {
			var u acp.UsageStats
			if json.Unmarshal([]byte(usageStr.String), &u) == nil {
				e.Usage = &u
			}
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func (s *SQLiteStore) DeleteHistory(id string) error {
	_, err := s.db.Exec(`DELETE FROM history WHERE id = ?`, id)
	return err
}

func (s *SQLiteStore) ClearHistory() error {
	_, err := s.db.Exec(`DELETE FROM history`)
	return err
}

type NotebookSummary struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	SourceCount  int    `json:"source_count"`
	MessageCount int    `json:"message_count"`
	UpdatedAt    string `json:"updated_at"`
}

func (s *SQLiteStore) ListNotebooks() ([]NotebookSummary, error) {
	rows, err := s.db.Query(
		`SELECT id, title, sources_json, messages_json, updated_at FROM workspace ORDER BY updated_at DESC`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []NotebookSummary
	for rows.Next() {
		var id, title, sourcesJSON, messagesJSON, updatedAt string
		if err := rows.Scan(&id, &title, &sourcesJSON, &messagesJSON, &updatedAt); err != nil {
			return nil, err
		}
		var srcs []PracticeSource
		var msgs []PracticeMessage
		_ = json.Unmarshal([]byte(sourcesJSON), &srcs)
		_ = json.Unmarshal([]byte(messagesJSON), &msgs)
		if id == "default" && (title == "" || title == "Untitled Notebook") {
			title = "Default Notebook"
		}
		list = append(list, NotebookSummary{
			ID:           id,
			Title:        title,
			SourceCount:  len(srcs),
			MessageCount: len(msgs),
			UpdatedAt:    updatedAt,
		})
	}
	return list, rows.Err()
}

func (s *SQLiteStore) CreateNotebook(title string) (string, error) {
	if title == "" {
		title = "Untitled Notebook"
	}
	id := uuid.NewString()
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := s.db.Exec(
		`INSERT INTO workspace (id, title, sources_json, messages_json, selected_lang, code, guide_count, updated_at)
		 VALUES (?, ?, '[]', '[]', 'javascript', '', 0, ?)`,
		id, title, now,
	)
	return id, err
}

func (s *SQLiteStore) RenameNotebook(id, title string) error {
	if id == "" || title == "" {
		return nil
	}
	_, err := s.db.Exec(`UPDATE workspace SET title = ?, updated_at = ? WHERE id = ?`, title, time.Now().UTC().Format(time.RFC3339), id)
	return err
}

func (s *SQLiteStore) DeleteNotebook(id string) error {
	_, err := s.db.Exec(`DELETE FROM workspace WHERE id = ?`, id)
	return err
}

func (s *SQLiteStore) GetWorkspace(id string) (*PracticeWorkspace, error) {
	if id == "" {
		id = "default"
	}
	row := s.db.QueryRow(
		`SELECT sources_json, messages_json, selected_lang, code, guide_count FROM workspace WHERE id = ?`,
		id,
	)
	var sourcesJSON, messagesJSON string
	ws := &PracticeWorkspace{
		Sources:      []PracticeSource{},
		Messages:     []PracticeMessage{},
		SelectedLang: "javascript",
	}
	err := row.Scan(&sourcesJSON, &messagesJSON, &ws.SelectedLang, &ws.Code, &ws.GuideCount)
	if err == sql.ErrNoRows {
		return ws, nil
	}
	if err != nil {
		return nil, err
	}
	_ = json.Unmarshal([]byte(sourcesJSON), &ws.Sources)
	_ = json.Unmarshal([]byte(messagesJSON), &ws.Messages)
	return ws, nil
}

func (s *SQLiteStore) SaveWorkspace(id string, ws PracticeWorkspace) error {
	if id == "" {
		id = "default"
	}
	if ws.Sources == nil {
		ws.Sources = []PracticeSource{}
	}
	if ws.Messages == nil {
		ws.Messages = []PracticeMessage{}
	}
	if ws.SelectedLang == "" {
		ws.SelectedLang = "javascript"
	}
	sourcesBytes, _ := json.Marshal(ws.Sources)
	messagesBytes, _ := json.Marshal(ws.Messages)

	_, err := s.db.Exec(
		`INSERT INTO workspace (id, title, sources_json, messages_json, selected_lang, code, guide_count, updated_at)
		 VALUES (?, 'Untitled Notebook', ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET
		   sources_json = excluded.sources_json,
		   messages_json = excluded.messages_json,
		   selected_lang = excluded.selected_lang,
		   code = excluded.code,
		   guide_count = excluded.guide_count,
		   updated_at = excluded.updated_at`,
		id,
		string(sourcesBytes),
		string(messagesBytes),
		ws.SelectedLang,
		ws.Code,
		ws.GuideCount,
		time.Now().UTC().Format(time.RFC3339),
	)
	return err
}
