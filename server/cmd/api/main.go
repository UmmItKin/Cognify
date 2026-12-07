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

	"github.com/UmmItKin/cognify/server/internal/acp"
	"github.com/UmmItKin/cognify/server/internal/config"
	"github.com/UmmItKin/cognify/server/internal/database"
	"github.com/UmmItKin/cognify/server/internal/handlers"
	"github.com/UmmItKin/cognify/server/internal/middleware"
	"github.com/UmmItKin/cognify/server/internal/repository"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	db, err := database.New(cfg.MongoURI, cfg.MongoDBName)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	log.Println("✅ Connected to MongoDB")

	if err := db.EnsureIndexes(context.Background()); err != nil {
		log.Fatalf("Failed to create indexes: %v", err)
	}
	log.Println("✅ MongoDB indexes ensured")

	userRepo := repository.NewUserRepository(db.Database)
	historyRepo := repository.NewHistoryRepository(db.Database)
	practiceRepo := repository.NewPracticeRepository(db.Database)
	settingsRepo := repository.NewSystemSettingRepository(db.Database)

	jwtConfig := &middleware.JWTConfig{
		Secret: cfg.JWTSecret,
		Expiry: cfg.JWTExpiry,
	}

	acpClient := acp.NewClient()
	defer acpClient.Close()

	authHandler := handlers.NewAuthHandler(userRepo, jwtConfig)
	historyHandler := handlers.NewHistoryHandler(historyRepo)
	practiceHandler := handlers.NewPracticeHandler(practiceRepo)
	settingsHandler := handlers.NewSettingsHandler(settingsRepo, historyRepo, acpClient)

	app := fiber.New(fiber.Config{
		AppName:      "Cognify API",
		ErrorHandler: errorHandler,
	})

	app.Use(recover.New())
	app.Use(logger.New(logger.Config{
		Format: "${time} | ${status} | ${latency} | ${method} ${path}\n",
	}))

	corsConfig := cors.Config{
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization",
		AllowMethods:     "GET, POST, PUT, DELETE, OPTIONS",
		AllowCredentials: true,
	}

	if cfg.CORSOrigins == "*" {
		corsConfig.AllowOriginsFunc = func(origin string) bool {
			return true
		}
	} else {
		corsConfig.AllowOrigins = cfg.CORSOrigins
	}

	app.Use(cors.New(corsConfig))

	app.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"name":    "Cognify API",
			"version": "1.0.0",
			"status":  "running",
			"docs": fiber.Map{
				"health": "/health",
				"api":    "/api/v1",
			},
		})
	})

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

	v1 := app.Group("/api/v1")

	v1.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"message": "Cognify API v1",
			"version": "1.0.0",
			"endpoints": fiber.Map{
				"auth": fiber.Map{
					"register": "POST /api/v1/auth/register",
					"login":    "POST /api/v1/auth/login",
					"me":       "GET /api/v1/auth/me (requires auth)",
				},
			},
		})
	})

	auth := v1.Group("/auth")
	auth.Post("/register", authHandler.Register)
	auth.Post("/login", authHandler.Login)

	auth.Get("/me", middleware.Protected(jwtConfig), authHandler.Me)
	auth.Put("/me", middleware.Protected(jwtConfig), authHandler.UpdateProfile)
	auth.Put("/password", middleware.Protected(jwtConfig), authHandler.ChangePassword)

	admin := v1.Group("/admin", middleware.Protected(jwtConfig), middleware.AdminOnly())
	admin.Get("/settings/llm", settingsHandler.GetAdminLLMConfig)
	admin.Put("/settings/llm/provider", settingsHandler.SetActiveProvider)
	admin.Put("/settings/llm/:provider", settingsHandler.UpdateLLMProvider)

	settings := v1.Group("/settings", middleware.Protected(jwtConfig))
	settings.Get("/llm", settingsHandler.GetLLMConfig)

	history := v1.Group("/history", middleware.Protected(jwtConfig))
	history.Get("/", historyHandler.List)
	history.Delete("/", historyHandler.Clear)
	history.Delete("/:id", historyHandler.Delete)

	practice := v1.Group("/practice", middleware.Protected(jwtConfig))
	practice.Get("/workspace", practiceHandler.GetWorkspace)
	practice.Put("/workspace", practiceHandler.SaveWorkspace)

	v1.Post("/llm/chat", middleware.Protected(jwtConfig), settingsHandler.ProxyLLM)
	v1.Post("/llm/chat/stream", middleware.Protected(jwtConfig), settingsHandler.ProxyLLMStream)
	v1.Get("/llm/usage", middleware.Protected(jwtConfig), settingsHandler.GetAgyUsage)

	go func() {
		if err := app.Listen(":" + cfg.Port); err != nil {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	log.Printf("🚀 Server running on http://localhost:%s", cfg.Port)
	log.Printf("📖 Environment: %s", cfg.Env)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down server...")

	if err := app.ShutdownWithTimeout(10 * time.Second); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server exited")
}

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
