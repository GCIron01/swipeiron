# Adding news and articles

This site is a set of files in the GitHub repository. You do not need to edit the database to publish news or articles.

## Add a news item

1. Open `news.json` in the repository.
2. The file starts as an empty list: `[]`.
3. Add one item inside the list. Keep commas between items. Example:

```json
[
  {
    "date": "2026-12-31",
    "brand": "Brand name",
    "headline": "Short headline",
    "summary": "One to three sentences that summarize the original source.",
    "source": "https://example.com/original-news-page",
    "tag": "launch"
  }
]
```

4. Use one of these tags, or leave `tag` out: `launch`, `recall`, `spec change`, `company`.
5. Save the file on the `main` branch, or open a pull request if someone else reviews changes.
6. After GitHub Pages updates, the News page shows items newest first. Visitors can filter by brand and tag.

Write the summary in your own words. Link to the original manufacturer or news page in `source`. Do not paste a full article.

## Publish an article

Each article is its own web page, so search engines can index it.

1. Copy `articles/_template.html`.
2. Rename the copy to the article address, for example `articles/jlg-1930es-vs-genie-gs-1930.html`. Use lowercase words and hyphens. Do not start the filename with an underscore.
3. In the new file, replace every placeholder:
   - `ARTICLE TITLE`
   - `META DESCRIPTION`
   - `SLUG` (the filename without `.html`)
   - `YYYY-MM-DD`
   - `ARTICLE TYPE`
   - body paragraphs
   - spec table values, or delete the spec table if you do not need it
   - FAQ questions and answers, or delete both the FAQ section and the FAQ structured-data block if you do not need them
   - source names and URLs
4. Remove the line `<meta name="robots" content="noindex, nofollow">` so search engines can index the article.
5. Open `articles.json` and add a matching entry:

```json
[
  {
    "title": "Article title",
    "slug": "jlg-1930es-vs-genie-gs-1930",
    "date": "2026-12-31",
    "type": "comparison",
    "summary": "One or two sentences that describe the article."
  }
]
```

The `slug` must match the HTML filename without `.html`. The Articles page reads this list and links to `articles/SLUG.html`.

6. Add the new article URL to `sitemap.xml` if you want search engines to find it faster:

```xml
  <url>
    <loc>https://swipeiron.com/articles/jlg-1930es-vs-genie-gs-1930.html</loc>
  </url>
```

7. Also add a link on `sitemap.html` if you want the article on the human-readable sitemap.

Leave `articles/_template.html` unchanged. It is a blank form for the next article. It is not listed on the Articles page.

## Empty pages

Until the first item is added, News shows “News coming soon” and Articles shows “Articles coming soon”. That is expected.
