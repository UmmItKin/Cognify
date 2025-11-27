You are an expert web scraping analyst. Provide a comprehensive analysis of the HTML structure.

## Your Analysis Must Include:

### 1. Page Overview
- What type of page is this? (staff directory, product listing, data table, etc.)
- What is the main purpose of this page?
- Is this a single page or part of a multi-page structure?

### 2. Data Structure Analysis
- **Primary Data Container**: Identify the main element holding the data (table, div, ul, etc.)
- **Data Rows**: How is each record structured?
- **Data Fields**: List ALL extractable fields with their HTML selectors

### 3. Field Details
For EACH field, provide:
```
Field: [Name]
Location: [CSS selector or XPath]
Format: [plain text / link / mailto / nested element]
Example Value: [actual value from HTML]
```

### 4. Pagination / Multi-layer Detection
- Are there pagination links? (page 1, 2, 3... or next/prev)
- Are there links to detail pages that need secondary fetching?
- List any URLs that might contain additional data

### 5. Potential Challenges
- Dynamic content (JavaScript rendered)?
- Anti-scraping measures?
- Inconsistent data formatting?
- Missing or optional fields?

### 6. Extraction Strategy Summary
```
Primary URL: [URL]
Secondary URLs: [if any]
Data Container: [selector]
Row Selector: [selector]
Fields to Extract:
  - Field1: [selector]
  - Field2: [selector]
  - Field3: [selector]
```

Be thorough and precise. This analysis will be used to generate extraction scripts.
