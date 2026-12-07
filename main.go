package main

import (
	"embed"
	"log"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"

	"github.com/UmmItKin/cognify/internal/store"
)

//go:embed all:dist
var assets embed.FS

func main() {
	s, err := store.Open()
	if err != nil {
		log.Fatalf("failed to open sqlite store: %v", err)
	}

	app := NewApp(s)

	err = wails.Run(&options.App{
		Title:     "Cognify",
		Width:     1360,
		Height:    860,
		MinWidth:  960,
		MinHeight: 640,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 28, G: 28, B: 30, A: 1},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Linux: &linux.Options{
			WebviewGpuPolicy: linux.WebviewGpuPolicyAlways,
			ProgramName:      "cognify",
		},
		Bind: []interface{}{
			app,
		},
	})
	if err != nil {
		log.Fatalf("wails error: %v", err)
	}
}
