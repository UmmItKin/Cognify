package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"

	"github.com/UmmItKin/humanizeAI/server/internal/config"
	"github.com/UmmItKin/humanizeAI/server/internal/database"
	"github.com/UmmItKin/humanizeAI/server/internal/handlers"
	"github.com/UmmItKin/humanizeAI/server/internal/middleware"
	"github.com/UmmItKin/humanizeAI/server/internal/repository"
)

func main() {
	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	// Connect to database
	db, err := database.New(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	log.Println("✅ Connected to PostgreSQL")

	// Run migrations
	if err := db.Migrate(context.Background()); err != nil {
		log.Fatalf("Failed to run migrations: %v", err)
	}
	log.Println("✅ Database migrations completed")

	// Initialize repositories
	userRepo := repository.NewUserRepository(db.Pool)
	flashcardRepo := repository.NewFlashcardRepository(db.Pool)
	examPaperRepo := repository.NewExamPaperRepository(db.Pool)
	examStatsRepo := repository.NewExamStatsRepository(db.Pool)
	cheatsheetRepo := repository.NewCheatsheetRepository(db.Pool)
	adminRepo := repository.NewAdminRepository(db.Pool)
	inviteCodeRepo := repository.NewInviteCodeRepository(db.StdDB())
	settingsRepo := repository.NewSystemSettingRepository(db.StdDB())

	// Create default invite code if none exists
	if err := inviteCodeRepo.CreateDefaultIfNone(context.Background()); err != nil {
		log.Printf("Warning: Failed to create default invite code: %v", err)
	}

	// Initialize JWT config
	jwtConfig := &middleware.JWTConfig{
		Secret: cfg.JWTSecret,
		Expiry: cfg.JWTExpiry,
	}

	// Initialize handlers
	authHandler := handlers.NewAuthHandler(userRepo, inviteCodeRepo, jwtConfig)
	flashcardHandler := handlers.NewFlashcardHandler(flashcardRepo)
	examPaperHandler := handlers.NewExamPaperHandler(examPaperRepo)
	examStatsHandler := handlers.NewExamStatsHandler(examStatsRepo)
	cheatsheetHandler := handlers.NewCheatsheetHandler(cheatsheetRepo)
	adminHandler := handlers.NewAdminHandler(adminRepo, inviteCodeRepo)
	settingsHandler := handlers.NewSettingsHandler(settingsRepo)

	// Create Fiber app
	app := fiber.New(fiber.Config{
		AppName:      "HumanizeAI API",
		ErrorHandler: errorHandler,
	})

	// Middleware
	app.Use(recover.New())
	app.Use(logger.New(logger.Config{
		Format: "${time} | ${status} | ${latency} | ${method} ${path}\n",
	}))
	app.Use(cors.New(cors.Config{
		AllowOrigins:     cfg.CORSOrigins,
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization",
		AllowMethods:     "GET, POST, PUT, DELETE, OPTIONS",
		AllowCredentials: true,
	}))

	// Root endpoint
	app.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"name":    "HumanizeAI API",
			"version": "1.0.0",
			"status":  "running",
			"docs": fiber.Map{
				"health": "/health",
				"api":    "/api/v1",
			},
		})
	})

	// Health check
	app.Get("/health", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()

		if err := db.Health(ctx); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"status":   "unhealthy",
				"database": "disconnected",
			})
		}

		return c.JSON(fiber.Map{
			"status":   "healthy",
			"database": "connected",
		})
	})

	// API v1 routes
	v1 := app.Group("/api/v1")
	
	// Public routes (no auth required)
	v1.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"message": "HumanizeAI API v1",
			"version": "1.0.0",
			"endpoints": fiber.Map{
				"auth": fiber.Map{
					"register": "POST /api/v1/auth/register",
					"login":    "POST /api/v1/auth/login",
					"me":       "GET /api/v1/auth/me (requires auth)",
				},
				"flashcards": fiber.Map{
					"create": "POST /api/v1/flashcards (requires auth)",
					"list":   "GET /api/v1/flashcards (requires auth)",
					"get":    "GET /api/v1/flashcards/:id (requires auth)",
					"update": "PUT /api/v1/flashcards/:id (requires auth)",
					"delete": "DELETE /api/v1/flashcards/:id (requires auth)",
				},
			},
		})
	})

	// Auth routes
	auth := v1.Group("/auth")
	auth.Post("/register", authHandler.Register)
	auth.Post("/login", authHandler.Login)
	
	// Protected auth routes
	auth.Get("/me", middleware.Protected(jwtConfig), authHandler.Me)
	auth.Put("/me", middleware.Protected(jwtConfig), authHandler.UpdateProfile)
	auth.Put("/password", middleware.Protected(jwtConfig), authHandler.ChangePassword)

	// Flashcard routes (all protected)
	flashcards := v1.Group("/flashcards", middleware.Protected(jwtConfig))
	flashcards.Post("/", flashcardHandler.CreateSet)
	flashcards.Get("/", flashcardHandler.ListSets)
	flashcards.Get("/:id", flashcardHandler.GetSet)
	flashcards.Put("/:id", flashcardHandler.UpdateSet)
	flashcards.Delete("/:id", flashcardHandler.DeleteSet)
	flashcards.Post("/:id/cards", flashcardHandler.AddCard)
	flashcards.Put("/:id/cards/:cardId", flashcardHandler.UpdateCard)
	flashcards.Delete("/:id/cards/:cardId", flashcardHandler.DeleteCard)

	// Exam Paper routes (all protected)
	examPapers := v1.Group("/exam-papers", middleware.Protected(jwtConfig))
	examPapers.Post("/", examPaperHandler.CreatePaper)
	examPapers.Get("/", examPaperHandler.ListPapers)
	examPapers.Get("/:id", examPaperHandler.GetPaper)
	examPapers.Delete("/:id", examPaperHandler.DeletePaper)

	// Exam Stats routes (all protected)
	examStats := v1.Group("/exam-stats", middleware.Protected(jwtConfig))
	examStats.Post("/", examStatsHandler.CreateExamStats)
	examStats.Get("/:statsId", examStatsHandler.GetExamStats)
	examStats.Get("/paper/:paperId", examStatsHandler.GetExamStatsByPaper)
	examStats.Get("/user/all", examStatsHandler.GetUserExamStats)
	examStats.Get("/:statsId/wrong-questions", examStatsHandler.GetWrongQuestions)

	// Cheatsheet routes (all protected)
	cheatsheets := v1.Group("/cheatsheets", middleware.Protected(jwtConfig))
	cheatsheets.Post("/", cheatsheetHandler.CreateCheatsheet)
	cheatsheets.Get("/", cheatsheetHandler.ListCheatsheets)
	cheatsheets.Get("/:id", cheatsheetHandler.GetCheatsheet)
	cheatsheets.Put("/:id", cheatsheetHandler.UpdateCheatsheet)
	cheatsheets.Delete("/:id", cheatsheetHandler.DeleteCheatsheet)

	// Admin routes (protected + admin only)
	admin := v1.Group("/admin", middleware.Protected(jwtConfig), middleware.AdminOnly())
	admin.Get("/stats", adminHandler.GetStats)
	admin.Get("/users", adminHandler.GetUsers)
	admin.Delete("/users/:id", adminHandler.DeleteUser)
	admin.Put("/users/:id/admin", adminHandler.UpdateUserAdmin)
	
	// Admin invite code routes
	admin.Get("/invite-codes", adminHandler.GetInviteCodes)
	admin.Post("/invite-codes", adminHandler.CreateInviteCode)
	admin.Put("/invite-codes/:id", adminHandler.UpdateInviteCode)
	admin.Delete("/invite-codes/:id", adminHandler.DeleteInviteCode)
	
	// Admin settings routes (LLM config)
	admin.Get("/settings/llm", settingsHandler.GetAdminLLMConfig)
	admin.Put("/settings/llm/provider", settingsHandler.SetActiveProvider)
	admin.Put("/settings/llm/:provider", settingsHandler.UpdateLLMProvider)
	admin.Put("/settings/gemini", settingsHandler.UpdateGeminiKey)

	// Settings routes (for all authenticated users)
	settings := v1.Group("/settings", middleware.Protected(jwtConfig))
	settings.Get("/llm", settingsHandler.GetLLMConfig)
	settings.Get("/gemini", settingsHandler.GetGeminiKey)

	// LLM Proxy route (for all authenticated users)
	v1.Post("/llm/chat", middleware.Protected(jwtConfig), settingsHandler.ProxyLLM)

	// Graceful shutdown
	go func() {
		if err := app.Listen(":" + cfg.Port); err != nil {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	log.Printf("🚀 Server running on http://localhost:%s", cfg.Port)
	log.Printf("📖 Environment: %s", cfg.Env)

	// Wait for interrupt signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down server...")

	if err := app.ShutdownWithTimeout(10 * time.Second); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server exited")
}

// errorHandler handles errors globally
func errorHandler(c *fiber.Ctx, err error) error {
	code := fiber.StatusInternalServerError
	message := "Internal Server Error"

	if e, ok := err.(*fiber.Error); ok {
		code = e.Code
		message = e.Message
	}

	return c.Status(code).JSON(fiber.Map{
		"error":   true,
		"message": message,
	})
}
