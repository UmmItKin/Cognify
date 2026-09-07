# Cognify

AI-powered learning and productivity platform.

## Stack

![Astro](https://img.shields.io/badge/Astro-FF5D01?style=for-the-badge&logo=astro&logoColor=white)
![Vue](https://img.shields.io/badge/Vue_3-4FC08D?style=for-the-badge&logo=vuedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![UnoCSS](https://img.shields.io/badge/UnoCSS-333333?style=for-the-badge&logo=unocss&logoColor=white)
![Go](https://img.shields.io/badge/Go_1.25-00ADD8?style=for-the-badge&logo=go&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-000000?style=for-the-badge&logo=bun&logoColor=white)

## Features

- **Document Tools** - Humanize, grammar fix, shorten, organize, brain dump
- **Exam Paper Generator** - Generate exams from notes, with AI grading
- **Flashcard Generator** - Create flashcards from PDF/text
- **Word Finder** - Find simpler word alternatives
- **APA Reference Generator** - APA 7th references from a URL

## Providers

Grok, Perplexity, Google Gemini

## TL;DR

```bash
./restart.sh --rebuild all
```

## Quick Start

```bash
# Development (PostgreSQL + Go API + Astro). Local-only project.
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
