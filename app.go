package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"github.com/UmmItKin/cognify/internal/acp"
	"github.com/UmmItKin/cognify/internal/store"
)

type PromptResponse struct {
	Content string          `json:"content"`
	Usage   *acp.UsageStats `json:"usage,omitempty"`
}

type App struct {
	ctx    context.Context
	acp    *acp.Client
	store  *store.SQLiteStore
	mu     sync.Mutex
	cancel context.CancelFunc
}

func NewApp(s *store.SQLiteStore) *App {
	return &App{
		acp:   acp.NewClient(),
		store: s,
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

func (a *App) shutdown(_ context.Context) {
	a.CancelPrompt()
	_ = a.acp.Close()
	_ = a.store.Close()
}

func (a *App) CancelPrompt() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancel != nil {
		a.cancel()
		a.cancel = nil
	}
}

func (a *App) RunPrompt(systemPrompt, userContent, mode, inputText string) (*PromptResponse, error) {
	a.mu.Lock()
	if a.cancel != nil {
		a.cancel()
	}
	reqCtx, cancel := context.WithCancel(a.ctx)
	a.cancel = cancel
	a.mu.Unlock()

	defer func() {
		a.mu.Lock()
		a.cancel = nil
		a.mu.Unlock()
		cancel()
	}()

	reply, usage, err := a.acp.PromptStream(reqCtx, systemPrompt, userContent, func(ev acp.ProgressEvent) {
		runtime.EventsEmit(a.ctx, "acp:progress", ev)
	})
	if err != nil {
		return nil, err
	}

	if mode != "" && reply != "" {
		savedInput := inputText
		if savedInput == "" {
			savedInput = userContent
		}
		_ = a.store.AddHistory(mode, savedInput, reply, usage)
	}

	return &PromptResponse{
		Content: reply,
		Usage:   usage,
	}, nil
}

func (a *App) GetQuota() (json.RawMessage, error) {
	return a.acp.FetchQuota(a.ctx)
}

func (a *App) ListHistory(limit int) ([]store.HistoryEntry, error) {
	return a.store.ListHistory(limit)
}

func (a *App) DeleteHistory(id string) error {
	return a.store.DeleteHistory(id)
}

func (a *App) ClearHistory() error {
	return a.store.ClearHistory()
}

func (a *App) ListNotebooks() ([]store.NotebookSummary, error) {
	return a.store.ListNotebooks()
}

func (a *App) CreateNotebook(title string) (string, error) {
	return a.store.CreateNotebook(title)
}

func (a *App) RenameNotebook(id, title string) error {
	return a.store.RenameNotebook(id, title)
}

func (a *App) DeleteNotebook(id string) error {
	return a.store.DeleteNotebook(id)
}

func (a *App) GetWorkspace(id string) (*store.PracticeWorkspace, error) {
	return a.store.GetWorkspace(id)
}

func (a *App) SaveWorkspace(id string, ws store.PracticeWorkspace) error {
	return a.store.SaveWorkspace(id, ws)
}

type LocalSkill struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Path        string `json:"path"`
	Content     string `json:"content"`
}

func parseSkillFrontmatter(raw, fallbackName string) (name, desc string) {
	name = fallbackName
	if !strings.HasPrefix(raw, "---") {
		return name, ""
	}
	rest := strings.TrimPrefix(raw, "---")
	end := strings.Index(rest, "\n---")
	if end < 0 {
		return name, ""
	}
	for _, line := range strings.Split(rest[:end], "\n") {
		trimmed := strings.TrimSpace(line)
		if v, ok := strings.CutPrefix(trimmed, "name:"); ok {
			v = strings.Trim(strings.TrimSpace(v), `"'`)
			if v != "" {
				name = v
			}
		} else if v, ok := strings.CutPrefix(trimmed, "description:"); ok {
			desc = strings.Trim(strings.TrimSpace(v), `"'`)
		}
	}
	return name, desc
}

func (a *App) ListLocalSkills() ([]LocalSkill, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	roots := []string{
		filepath.Join(home, ".gemini", "config", "skills"),
		filepath.Join(home, ".agents", "skills"),
		filepath.Join(home, ".claude", "skills"),
	}
	seen := make(map[string]struct{})
	var skills []LocalSkill
	for _, root := range roots {
		entries, err := os.ReadDir(root)
		if err != nil {
			continue
		}
		for _, entry := range entries {
			skillPath := filepath.Join(root, entry.Name(), "SKILL.md")
			data, err := os.ReadFile(skillPath)
			if err != nil {
				continue
			}
			content := strings.TrimSpace(string(data))
			if content == "" {
				continue
			}
			name, desc := parseSkillFrontmatter(content, entry.Name())
			if _, dup := seen[name]; dup {
				continue
			}
			seen[name] = struct{}{}
			skills = append(skills, LocalSkill{
				Name:        name,
				Description: desc,
				Path:        skillPath,
				Content:     content,
			})
		}
	}
	sort.Slice(skills, func(i, j int) bool {
		return skills[i].Name < skills[j].Name
	})
	return skills, nil
}
