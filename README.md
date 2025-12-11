# LK AI (HumanizeAI)

A full-stack web application for AI-powered text processing and humanization. Transform AI-generated content into natural, human-like text with multiple tools and styles.

## Features

### Document Tools
- **Normal** - Standard humanization with natural flow
- **Enhanced Human** - More natural, conversational output
- **Grammar Fix** - Fix grammar without changing meaning
- **Chit-chat** - Casual, friendly tone
- **Academic** - Formal academic style
- **Shorten** - Condense text while maintaining key information
- **Reduction** - Reduce to specific word count with AI feasibility analysis
- **Organize** - Restructure messy text
- **Brain Dump** - Turn scattered thoughts into structured content

### Additional Tools
- **Word Finder** - Find word alternatives
- **Translate** - 中文 ↔ English translation
- **Regex Helper** - AI-powered regex assistance
- **Linux Command** - Linux command help
- **APA Reference** - APA 7th edition citation generator
- **Flashcard Generator** - Create flashcards from PDF/text using Gemini AI
- **Exam Paper Generator** - Generate professional exam papers with various question types
  - Interactive quiz mode with instant feedback
  - AI grading for essay/short-answer questions (Gemini)
  - Practice mode (swipeable cards) and Paper mode (traditional view)
  - Hints for each question
- **Lecture Mode** - Real-time voice-to-voice AI tutoring with Gemini Live

### Platform Features
- **Multi-Provider Support** - Grok, OpenAI, DeepSeek, Perplexity, Gemini
- **User Authentication** - JWT-based auth with invite code system
- **Role-Based Access** - Super Admin, Admin, and User tiers
- **History Tracking** - Automatic saving of all results
- **Diff View** - See exactly what changes were made

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) package manager
- [Docker](https://docker.com) & Docker Compose (for full stack)
- API key from one of the supported providers:
  - [Grok (xAI)](https://console.x.ai)
  - [OpenAI](https://platform.openai.com)
  - [DeepSeek](https://platform.deepseek.com)
  - [Perplexity](https://perplexity.ai)
  - [Google Gemini](https://aistudio.google.com) (for Flashcard & Lecture Mode)

### Quick Start (Full Stack)

```bash
git clone https://github.com/UmmItKin/humanizeAI.git
cd humanizeAI

# Start all services (PostgreSQL + Go API + Astro Frontend)
make dev
# Or: docker compose --profile dev up

# Access the app at http://localhost:4321
# API runs at http://localhost:8081
```

### Frontend Only

```bash
bun install
bun run dev
```

### Docker Commands

```bash
# Development with hot reload
docker compose --profile dev up -d --build

# Full rebuild (clears cache)
./restart.sh --fresh

# Production mode (with nginx)
docker compose --profile prod up -d --build

# View logs
docker compose --profile dev logs -f
```

### Configuration

1. Register with an invite code (default: `WELCOME2025`)
2. Navigate to the Settings page (admin) or use client-side API keys
3. Enter your API key for your preferred provider
4. Select your preferred model

## Tech Stack

### Frontend
- **Framework**: Astro 5 + React 19
- **Styling**: Tailwind CSS v4 + shadcn/ui + Radix UI
- **Routing**: React Router DOM v7 (SPA)
- **Icons**: Iconify + Lucide

### Backend
- **Language**: Go 1.25
- **Framework**: Fiber v2.52
- **Database**: PostgreSQL 17
- **Auth**: JWT + bcrypt

### Deployment
- **Development**: Docker Compose (PostgreSQL + Go API + Astro)
- **Production**: Vercel (frontend) or Docker/VPS (full stack)

## Role System

| Role | Permissions |
|------|-------------|
| **Super Admin** | Full access, manage all users |
| **Admin** | Admin features, can promote users, manage users they promoted |
| **User** | Free Plan features |

## Environment Variables

```bash
# Backend
PORT=8081
DATABASE_URL=postgres://humanize:humanize_secret@postgres:5432/humanizeai
JWT_SECRET=your-secret-key
CORS_ORIGINS=http://localhost:4321

# Frontend
PUBLIC_API_URL=http://localhost:8081
```

## License

This project is licensed under the [AGPLv3 License](https://www.gnu.org/licenses/agpl-3.0.en.html).

## Contributing

Contributions are welcome! Please use conventional commit style.