# LK AI

AI-powered document processing and learning tools.

## Stack

![Astro](https://img.shields.io/badge/Astro-FF5D01?style=for-the-badge&logo=astro&logoColor=white)
![React](https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Go](https://img.shields.io/badge/Go_1.25-00ADD8?style=for-the-badge&logo=go&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-000000?style=for-the-badge&logo=bun&logoColor=white)

## Features

- **Document Tools** - Humanize, grammar fix, summarize, organize text
- **Exam Paper Generator** - Generate exams with AI grading
- **Flashcard Generator** - Create flashcards from PDF/text
- **Word Finder** - Find word alternatives
- **Regex Helper** - AI-powered regex assistance
- **Linux Command Helper** - Command explanation and generation
- **Lecture Mode** - Voice-to-voice AI tutoring

## Providers

Grok, OpenAI, DeepSeek, Perplexity, Google Gemini

## TL;DR

```bash
./restart.sh --rebuild all
```

## Quick Start

```bash
# Development (PostgreSQL + Go API + Astro)
docker compose --profile dev up -d --build

# Frontend: http://localhost:4321
# API: http://localhost:8081
```

## Frontend Only

```bash
bun install
bun run dev
```

## Release

```bash
bun run release
```

## License

[AGPLv3](https://www.gnu.org/licenses/agpl-3.0.en.html)
