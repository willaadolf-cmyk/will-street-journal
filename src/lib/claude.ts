import Anthropic from '@anthropic-ai/sdk';
import type { Source } from '@/lib/types';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

interface GeneratedStory {
  title: string;
  summary: string;
  detail: string;
  tag?: string;
  sources?: Source[];
  // Raw URL list from the model, before enrichment
  source_urls?: string[];
}

interface GeneratedEdition {
  headline: string;
  market: { stories: GeneratedStory[] };
  economy: { stories: GeneratedStory[] };
  culture: { stories: GeneratedStory[] };
}

export interface UsageInfo {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_creation_tokens: number;
  cache_read_tokens: number;
  web_search_count: number;
  cost_usd: number;
}

// Pricing (USD per million tokens) as of 2026
// claude-sonnet-4-20250514
const PRICING: Record<
  string,
  { input: number; output: number; cache_creation: number; cache_read: number }
> = {
  'claude-sonnet-4-20250514': {
    input: 3,
    output: 15,
    cache_creation: 3.75,
    cache_read: 0.3,
  },
};

// Web search: $10 per 1,000 searches
const WEB_SEARCH_COST_PER_CALL = 10 / 1000;

export function calculateCost(params: {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_creation_tokens: number;
  cache_read_tokens: number;
  web_search_count: number;
}): number {
  const p = PRICING[params.model] ?? PRICING['claude-sonnet-4-20250514'];
  const tokenCost =
    (params.input_tokens * p.input) / 1_000_000 +
    (params.output_tokens * p.output) / 1_000_000 +
    (params.cache_creation_tokens * p.cache_creation) / 1_000_000 +
    (params.cache_read_tokens * p.cache_read) / 1_000_000;
  const searchCost = params.web_search_count * WEB_SEARCH_COST_PER_CALL;
  return tokenCost + searchCost;
}

function extractDomain(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Parse web_search_tool_result blocks from the response to build a map
 * of url -> { title, domain } so we can enrich story sources.
 */
function buildSourcePool(
  content: Anthropic.Messages.ContentBlock[]
): Map<string, Source> {
  const pool = new Map<string, Source>();

  for (const block of content) {
    const b = block as {
      type: string;
      content?: Array<{
        type: string;
        url?: string;
        title?: string;
      }>;
    };
    if (b.type !== 'web_search_tool_result') continue;
    if (!Array.isArray(b.content)) continue;

    for (const item of b.content) {
      if (item.type !== 'web_search_result') continue;
      if (!item.url) continue;
      const url = item.url;
      if (!pool.has(url)) {
        pool.set(url, {
          url,
          title: item.title ?? undefined,
          domain: extractDomain(url),
        });
      }
    }
  }

  return pool;
}

/**
 * Enrich story.source_urls with titles/domains from the pool.
 * Returns the final `sources` array. Dedupes by URL.
 */
function enrichSources(
  urls: string[] | undefined,
  pool: Map<string, Source>
): Source[] {
  if (!Array.isArray(urls) || urls.length === 0) return [];
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const raw of urls) {
    if (typeof raw !== 'string') continue;
    const url = raw.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const fromPool = pool.get(url);
    if (fromPool) {
      out.push(fromPool);
    } else {
      out.push({ url, domain: extractDomain(url) });
    }
  }
  return out;
}

export async function generateDailyEdition(): Promise<{
  edition: GeneratedEdition;
  usage: UsageInfo;
}> {
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  });

  const prompt = `You are the AI editor behind "Will Street Journal," a personal daily news briefing styled like a luxury editorial newspaper. Today is ${today}.

Use web search to find the most important news stories of today. Then compile them into a single JSON object with this exact structure:

{
  "headline": "The single most important story of the day as a newspaper headline",
  "market": {
    "stories": [
      {
        "title": "Headline for this story",
        "summary": "1-2 sentence summary for the collapsed view",
        "detail": "Full article, 2-3 paragraphs. Comprehensive but concise. Separate paragraphs with double newlines.",
        "tag": "TICKER or LABEL",
        "source_urls": ["https://...", "https://..."]
      }
    ]
  },
  "economy": { "stories": ["...same structure..."] },
  "culture": { "stories": ["...same structure..."] }
}

Content requirements:
- HEADLINE: The single biggest story of the day, punchy newspaper headline style
- MARKET (5 stories total):
  - 1-2 genuinely important market stories (indices, sectors, deals, IPOs)
  - 3 individual stocks to watch with clear catalysts (earnings, announcements, price moves)
  - Tags: stock tickers (AAPL, NVDA) or labels (EARNINGS, M&A, IPO, MARKETS)
- ECONOMY (3-5 stories):
  - Material macro movers: CPI, PPI, Fed, jobs, tariffs, trade, GDP, housing
  - Tags: FED, CPI, JOBS, TARIFFS, GDP, TRADE, HOUSING
- CULTURE (3-5 stories):
  - Notable things in music, film, TV, anime, broadway, video games, pop culture
  - Only things genuinely worth knowing about — no filler
  - Tags: FILM, MUSIC, TV, ANIME, GAMES, THEATER, STREAMING

Source URLs:
- For every story, include a "source_urls" array with 2-4 direct URLs to the web pages you used as sources.
- Use the exact URLs returned by your web_search tool (not paraphrased).
- Prefer primary sources (company press releases, official filings, wire reports) over aggregators.
- Omit the field or use an empty array only if you genuinely had no web source for that story.

Writing style:
- Authoritative, concise — like the Wall Street Journal
- No fluff, no filler, no hedging
- Headlines: present tense, active voice, real newspaper style
- Summaries: 1-2 crisp sentences
- Details: comprehensive, readable in under 3 minutes, paragraphs separated by \\n\\n

Return ONLY the raw JSON object. No markdown, no code blocks, no explanation.`;

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 16000,
    tools: [
      {
        type: 'web_search_20250305',
        name: 'web_search',
        max_uses: 10,
      } as unknown as Anthropic.Tool,
    ],
    messages: [{ role: 'user', content: prompt }],
  });

  // Extract text content from response (skip search result blocks)
  const textBlocks = response.content.filter(
    (block): block is Anthropic.TextBlock => block.type === 'text'
  );

  const text = textBlocks.map((b) => b.text).join('');

  // Clean up potential markdown wrapping
  let jsonStr = text.trim();
  if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }

  // Strip <cite> tags from web search results
  jsonStr = jsonStr.replace(/<\/?cite[^>]*>/g, '');

  const edition: GeneratedEdition = JSON.parse(jsonStr);

  // Build pool of all sources seen by web_search, then enrich each story
  const pool = buildSourcePool(response.content);
  for (const cat of ['market', 'economy', 'culture'] as const) {
    const stories = edition[cat]?.stories ?? [];
    for (const s of stories) {
      s.sources = enrichSources(s.source_urls, pool);
      delete s.source_urls;
    }
  }

  // Count web searches: server_tool_use blocks with name === 'web_search'
  const webSearchCount = response.content.filter(
    (block) =>
      (block as { type: string; name?: string }).type === 'server_tool_use' &&
      (block as { type: string; name?: string }).name === 'web_search'
  ).length;

  const model = 'claude-sonnet-4-20250514';
  const input_tokens = response.usage.input_tokens ?? 0;
  const output_tokens = response.usage.output_tokens ?? 0;
  const cache_creation_tokens =
    (response.usage as { cache_creation_input_tokens?: number })
      .cache_creation_input_tokens ?? 0;
  const cache_read_tokens =
    (response.usage as { cache_read_input_tokens?: number })
      .cache_read_input_tokens ?? 0;

  const cost_usd = calculateCost({
    model,
    input_tokens,
    output_tokens,
    cache_creation_tokens,
    cache_read_tokens,
    web_search_count: webSearchCount,
  });

  const usage: UsageInfo = {
    model,
    input_tokens,
    output_tokens,
    cache_creation_tokens,
    cache_read_tokens,
    web_search_count: webSearchCount,
    cost_usd,
  };

  return { edition, usage };
}
