package acp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"sync"
	"sync/atomic"
)

// Client manages a local `agy acp` subprocess over stdio JSON-RPC.
// Requests are serialized with a mutex so each call gets a clean session
// without interleaving stdio frames.
type Client struct {
	mu          sync.Mutex
	cmd         *exec.Cmd
	stdin       io.WriteCloser
	lines       <-chan lineResult
	nextID      atomic.Int64
	initialized bool
}

type lineResult struct {
	data []byte
	err  error
}

type rpcRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int64  `json:"id"`
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

type rpcMessage struct {
	ID     *int64          `json:"id"`
	Method string          `json:"method"`
	Params json.RawMessage `json:"params"`
	Result json.RawMessage `json:"result"`
	Error  *rpcError       `json:"error"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

// NewClient creates a lazy ACP client; the subprocess starts on first Prompt.
func NewClient() *Client {
	return &Client{}
}

// ProgressEvent reports real-time ACP execution stages.
type ProgressEvent struct {
	Stage   string `json:"stage"`
	Message string `json:"message"`
	Chars   int    `json:"chars,omitempty"`
}

// UsageStats holds token counts returned by an ACP session/prompt turn.
type UsageStats struct {
	InputTokens      int `json:"inputTokens"`
	OutputTokens     int `json:"outputTokens"`
	ThoughtTokens    int `json:"thoughtTokens"`
	CachedReadTokens int `json:"cachedReadTokens"`
	TotalTokens      int `json:"totalTokens"`
}

// Prompt runs a single-turn prompt in a fresh ACP session and returns the
// concatenated assistant text response.
func (c *Client) Prompt(ctx context.Context, systemPrompt, userContent string) (string, error) {
	reply, _, err := c.PromptStream(ctx, systemPrompt, userContent, nil)
	return reply, err
}

// PromptStream runs a single-turn prompt and invokes onProgress for each stage.
func (c *Client) PromptStream(ctx context.Context, systemPrompt, userContent string, onProgress func(ProgressEvent)) (string, *UsageStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	emit := func(ev ProgressEvent) {
		if onProgress != nil {
			onProgress(ev)
		}
	}

	if !c.initialized || c.cmd == nil {
		emit(ProgressEvent{Stage: "starting", Message: "Starting Antigravity ACP..."})
	}
	if err := c.ensureStartedLocked(ctx); err != nil {
		return "", nil, err
	}

	emit(ProgressEvent{Stage: "session", Message: "Creating ACP session..."})
	sessID, err := c.newSessionLocked(ctx)
	if err != nil {
		// Retry once if the persistent subprocess died between requests.
		c.resetLocked()
		emit(ProgressEvent{Stage: "starting", Message: "Restarting Antigravity ACP..."})
		if startErr := c.ensureStartedLocked(ctx); startErr != nil {
			return "", nil, startErr
		}
		emit(ProgressEvent{Stage: "session", Message: "Creating ACP session..."})
		sessID, err = c.newSessionLocked(ctx)
		if err != nil {
			c.resetLocked()
			return "", nil, err
		}
	}

	promptText := userContent
	if strings.TrimSpace(systemPrompt) != "" {
		promptText = "[System Instructions]\n" + systemPrompt + "\n\n[User Input]\n" + userContent
	}

	emit(ProgressEvent{Stage: "thinking", Message: "Sending prompt to model..."})
	reqID := c.nextID.Add(1)
	if err := c.sendLocked(rpcRequest{
		JSONRPC: "2.0",
		ID:      reqID,
		Method:  "session/prompt",
		Params: map[string]any{
			"sessionId": sessID,
			"prompt": []map[string]string{
				{"type": "text", "text": promptText},
			},
		},
	}); err != nil {
		c.resetLocked()
		return "", nil, err
	}

	var out strings.Builder
	lastStage := ""
	for {
		msg, err := c.readMessageLocked(ctx)
		if err != nil {
			c.resetLocked()
			return "", nil, err
		}

		// Collect streamed text chunks and progress updates for this session.
		if msg.Method == "session/update" && len(msg.Params) > 0 {
			var params struct {
				SessionID string `json:"sessionId"`
				Update    struct {
					SessionUpdate string `json:"sessionUpdate"`
					Content       struct {
						Type string `json:"type"`
						Text string `json:"text"`
					} `json:"content"`
				} `json:"update"`
			}
			if json.Unmarshal(msg.Params, &params) == nil && params.SessionID == sessID {
				switch params.Update.SessionUpdate {
				case "agent_thought_chunk":
					if lastStage != "thinking" {
						lastStage = "thinking"
						emit(ProgressEvent{Stage: "thinking", Message: "Model is thinking..."})
					}
				case "agent_message_chunk":
					if params.Update.Content.Type == "text" {
						out.WriteString(params.Update.Content.Text)
						lastStage = "generating"
						emit(ProgressEvent{
							Stage:   "generating",
							Message: "Generating response...",
							Chars:   out.Len(),
						})
					}
				}
			}
			continue
		}

		if msg.ID != nil && *msg.ID == reqID {
			if msg.Error != nil {
				return "", nil, fmt.Errorf("acp error (%d): %s", msg.Error.Code, msg.Error.Message)
			}
			var res struct {
				Usage *UsageStats `json:"usage"`
			}
			_ = json.Unmarshal(msg.Result, &res)
			return out.String(), res.Usage, nil
		}
	}
}

// FetchQuota runs `agy usage --json` and returns the parsed quota data object.
func (c *Client) FetchQuota(ctx context.Context) (json.RawMessage, error) {
	cmd := exec.CommandContext(ctx, "agy", "usage", "--json")
	cmd.Dir = os.TempDir()
	out, err := cmd.Output()
	if err != nil {
		return nil, fmt.Errorf("failed to fetch agy usage: %w", err)
	}

	var envelope struct {
		Status  string `json:"status"`
		Command struct {
			Data json.RawMessage `json:"data"`
		} `json:"command"`
	}
	if err := json.Unmarshal(out, &envelope); err != nil {
		return nil, fmt.Errorf("failed to parse agy usage: %w", err)
	}
	if len(envelope.Command.Data) == 0 {
		return nil, errors.New("agy usage returned empty quota data")
	}
	return envelope.Command.Data, nil
}

// Close terminates the underlying `agy acp` subprocess if running.
func (c *Client) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.resetLocked()
	return nil
}

func (c *Client) ensureStartedLocked(ctx context.Context) error {
	if c.initialized && c.cmd != nil {
		return nil
	}

	cmd := exec.Command("agy", "acp", "--include-default-customizations=false")
	cmd.Dir = os.TempDir()

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return fmt.Errorf("failed to open acp stdin: %w", err)
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return fmt.Errorf("failed to open acp stdout: %w", err)
	}

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to start agy acp (is agy installed on host?): %w", err)
	}

	ch := make(chan lineResult, 32)
	go func() {
		defer close(ch)
		reader := bufio.NewReaderSize(stdout, 64*1024)
		for {
			line, err := reader.ReadBytes('\n')
			if len(line) > 0 {
				ch <- lineResult{data: line}
			}
			if err != nil {
				ch <- lineResult{err: err}
				return
			}
		}
	}()

	c.cmd = cmd
	c.stdin = stdin
	c.lines = ch

	initID := c.nextID.Add(1)
	if err := c.sendLocked(rpcRequest{
		JSONRPC: "2.0",
		ID:      initID,
		Method:  "initialize",
		Params: map[string]any{
			"protocolVersion":    1,
			"clientCapabilities": map[string]any{},
		},
	}); err != nil {
		c.resetLocked()
		return err
	}

	if _, err := c.waitForIDLocked(ctx, initID); err != nil {
		c.resetLocked()
		return fmt.Errorf("acp initialize failed: %w", err)
	}

	c.initialized = true
	return nil
}

func (c *Client) newSessionLocked(ctx context.Context) (string, error) {
	sessReqID := c.nextID.Add(1)
	if err := c.sendLocked(rpcRequest{
		JSONRPC: "2.0",
		ID:      sessReqID,
		Method:  "session/new",
		Params: map[string]any{
			"cwd":        os.TempDir(),
			"mcpServers": []any{},
		},
	}); err != nil {
		return "", err
	}

	msg, err := c.waitForIDLocked(ctx, sessReqID)
	if err != nil {
		return "", err
	}

	var res struct {
		SessionID string `json:"sessionId"`
	}
	if err := json.Unmarshal(msg.Result, &res); err != nil || res.SessionID == "" {
		return "", errors.New("acp session/new returned empty sessionId")
	}
	return res.SessionID, nil
}

func (c *Client) sendLocked(req rpcRequest) error {
	payload, err := json.Marshal(req)
	if err != nil {
		return err
	}
	payload = append(payload, '\n')
	_, err = c.stdin.Write(payload)
	return err
}

func (c *Client) readMessageLocked(ctx context.Context) (*rpcMessage, error) {
	for {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case res, ok := <-c.lines:
			if !ok {
				return nil, io.EOF
			}
			if res.err != nil {
				return nil, res.err
			}
			var msg rpcMessage
			if err := json.Unmarshal(res.data, &msg); err != nil {
				continue
			}
			return &msg, nil
		}
	}
}

func (c *Client) waitForIDLocked(ctx context.Context, id int64) (*rpcMessage, error) {
	for {
		msg, err := c.readMessageLocked(ctx)
		if err != nil {
			return nil, err
		}
		if msg.ID != nil && *msg.ID == id {
			if msg.Error != nil {
				return nil, fmt.Errorf("acp error (%d): %s", msg.Error.Code, msg.Error.Message)
			}
			return msg, nil
		}
	}
}

func (c *Client) resetLocked() {
	c.initialized = false
	if c.stdin != nil {
		_ = c.stdin.Close()
		c.stdin = nil
	}
	if c.cmd != nil && c.cmd.Process != nil {
		_ = c.cmd.Process.Kill()
		_ = c.cmd.Wait()
	}
	c.cmd = nil
	c.lines = nil
}
