# LK AI (HumanizeAI)

A web application for AI-powered text processing and humanization. Transform AI-generated content into natural, human-like text with multiple tools and styles.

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

### Additional Tools
- **Word Finder** - Find word alternatives
- **Translate** - 中文 ↔ English translation
- **Regex Helper** - AI-powered regex assistance
- **Linux Command** - Linux command help
- **APA Reference** - APA 7th edition citation generator

### Other Features
- **Multi-Provider Support** - Grok, OpenAI, DeepSeek, Perplexity
- **History Tracking** - Automatic saving of all results
- **Diff View** - See exactly what changes were made
- **Google Translate Integration** - Quick translation access

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) package manager
- API key from one of the supported providers:
  - [Grok (xAI)](https://console.x.ai)
  - [OpenAI](https://platform.openai.com)
  - [DeepSeek](https://platform.deepseek.com)

### Installation

```bash
git clone https://github.com/UmmItKin/humanizeAI.git
cd humanizeAI
bun install
bun run dev
```

### Docker Deployment

```bash
# Production
docker compose up -d --build

# Development (with hot reload)
docker compose --profile dev up --build humanizeai-dev
```

### Configuration

1. Navigate to the Settings page
2. Enter your API key for your preferred provider
3. Select your preferred model
4. Click "Save" to store locally

## Tech Stack

- **Framework**: Astro 5 + React 19
- **Styling**: Tailwind CSS v4 + shadcn/ui
- **Icons**: Iconify + Lucide
- **Deployment**: Vercel / Docker

## License

This project is licensed under the [AGPLv3 License](https://www.gnu.org/licenses/agpl-3.0.en.html).

## Contributing

Contributions are welcome! Please use conventional commit style.