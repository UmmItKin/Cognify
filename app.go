package main

import (
	"context"
	"encoding/json"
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

func (a *App) GetWorkspace() (*store.PracticeWorkspace, error) {
	return a.store.GetWorkspace()
}

func (a *App) SaveWorkspace(ws store.PracticeWorkspace) error {
	return a.store.SaveWorkspace(ws)
}
