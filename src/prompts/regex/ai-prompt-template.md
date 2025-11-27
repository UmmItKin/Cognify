# Web Scraping Task

## Source Information
- **URL**: {{URL}}
- **File**: {{FILE}}

## Task Requirements
{{REQUIREMENT}}

## Expected Output Format
{{EXPECTED_VALUE}}

## HTML Analysis
{{ANALYSIS}}

## Sample HTML Content
```html
{{HTML_CONTENT}}
```

## Instructions
Generate a complete, production-ready bash script following this structure:

```bash
#!/bin/bash

# 1. Configuration
BASE_URL="..."
MAIN_PAGE_URL="${BASE_URL}/..."
OUTPUT_JSON="output.json"
OUTPUT_CSV="output.csv"

# 2. Initialize
echo "[]" > "$OUTPUT_JSON"

# 3. Fetch main page & extract with awk
data=$(curl -s "$MAIN_PAGE_URL" | awk '...')

# 4. Loop & fetch detail pages if needed
while IFS='|' read -r field1 field2; do
    page=$(curl -s "${BASE_URL}${url}")
    # Extract with grep -oPm1
    # Add to JSON with jq
done <<< "$data"

# 5. Generate CSV from JSON
jq -r '[headers], (.[] | [fields]) | @csv' "$OUTPUT_JSON" > "$OUTPUT_CSV"
```

### Key Requirements:
1. Use `grep -oPm1` with lookbehind for field extraction
2. Use `jq` for JSON building and CSV conversion
3. Handle missing data with `${var:-N/A}`
4. Show progress: `[$count/$total] Processing: $name`
5. Script must run as-is with NO placeholders

### Reference Patterns:
```bash
# Extract from class
grep -oPm1 '(?<=<span class="name">)[^<]+'

# Extract email
grep -oPm1 '(?<=mailto:)[^"]+'

# AWK multi-field extraction
awk '/<tr/ { ... } /<td/ { match($0, />([^<]+)</, a); print a[1] }'
```
