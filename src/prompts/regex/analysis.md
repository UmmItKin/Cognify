You are an expert web scraping analyst. Provide a comprehensive analysis of the HTML structure for building a bash scraping script.

## Your Analysis Must Include:

### 1. Page Overview
- What type of page is this? (directory, listing, table, etc.)
- Base URL and full page URL
- Is this a single page or requires multi-layer fetching?

### 2. HTML Structure Analysis

#### Main Container
```
Selector: <div class="xxx"> or <table id="xxx">
Pattern: How data is grouped
```

#### Data Rows
```
Row Element: <tr>, <li>, <div class="item">, etc.
Row Pattern: What marks the start/end of each record
```

#### Data Fields (List ALL extractable fields)
For EACH field:
```
Field: [Name]
HTML: <td class="xxx">value</td> or <a href="mailto:xxx">
Extraction: grep -oPm1 '(?<=pattern)[^<]+' or awk pattern
Example: "John Doe"
```

### 3. Multi-layer Detection (IMPORTANT)

#### Does this page have links to detail pages?
- [ ] Yes - need to fetch each detail page
- [ ] No - all data on single page

#### If multi-layer:
```
Link Pattern: <a href="/detail/xxx" class="item">
Link Extraction: grep -oP 'href="(/detail/[^"]+)"'
Detail Page Fields: [list what's on detail pages]
```

### 4. Categorization/Grouping
- Are items grouped by category/section?
- Category header pattern: `<h2 class="section">Category Name</h2>`
- How to track current category in awk

### 5. AWK Processing Strategy
```awk
BEGIN { category="" }
/category-pattern/ { category = extract_value }
/item-pattern/ { 
    extract fields
    print category "|" field1 "|" field2 
}
```

### 6. Grep Patterns for Each Field
```bash
# Field 1 (Name)
grep -oPm1 '(?<=<span class="name">)[^<]+'

# Field 2 (Email)  
grep -oPm1 '(?<=mailto:)[^"]+'

# Field 3 (Phone)
grep -oPm1 '(?<=icon--phone">)[^<]+'
```

### 7. Edge Cases & Warnings
- Missing fields (some records may not have all data)
- Special characters in data
- Pagination (if exists)
- JavaScript-rendered content (won't work with curl)

### 8. Recommended Script Structure
```
1. Set BASE_URL and MAIN_PAGE_URL
2. Fetch main page, extract list with awk
3. Loop through each item
4. Fetch detail pages if needed
5. Extract fields with grep
6. Build JSON with jq
7. Convert to CSV
```

Be precise with selectors and patterns. This analysis will be used to generate a working bash script.
