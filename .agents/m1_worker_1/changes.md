# Changes Report — Milestone 1 (m1_worker_1)

## Summary of Changes
Implemented Milestone 1: Multi-Market Data Engine & AI News/Sentiment Engine with Fallbacks for StockScope.

## Detailed File Modifications

### 1. `src/utils/ticker.js` (Created)
- Implemented `parseTicker(input)` supporting prefixes `sh`, `sz`, `bj`, `hk`, `us`, `jp`, `kr`, `tw`, `etf` as well as EastMoney `secid` format (`1.600519`, `116.00700`, `105.AAPL`), Yahoo Finance symbols (`600519.SS`, `0700.HK`, `AAPL`), and global indices (`N225`, `KS11`, `HSI`, `NDX`).
- Implemented `convertTicker(input, targetFormat)` for converting between `secid`, `yahoo`, `prefixed`, and `symbol`.
- Exported `INDEX_MAP` and `POPULAR_ETFS` Set.

### 2. `src/utils/constants.js` (Updated)
- Re-exported `INDEX_MAP`, `INDEX_KEYS`, `parseTicker`, and `convertTicker`.
- Updated `getSecId(code)` and `getCleanCode(secidOrCode)` to delegate to `parseTicker` for multi-market support while maintaining 100% backward compatibility.
- Added `getYahooSymbol(code)` export.

### 3. `functions/api/quote.ts` (Updated)
- Implemented Cloudflare Edge Function for multi-market real-time quotes.
- Implemented primary data source: EastMoney Push API (`push2.eastmoney.com`).
- Implemented fallback level 1: Yahoo Finance API (`query1.finance.yahoo.com/v7/finance/quote`). Automatically converts secids to Yahoo symbols, fetches quotes, and maps Yahoo fields into standard EastMoney `diff` array format.
- Implemented fallback level 2: Free empty response (`source: 'empty_fallback'`, `rc: 0`) preventing frontend crashes when upstream services or keys are unavailable.

### 4. `functions/api/kline.ts` (Updated)
- Implemented Cloudflare Edge Function for multi-market historical K-lines.
- Implemented primary data source: EastMoney Kline API (`push2his.eastmoney.com`).
- Implemented fallback level 1: Yahoo Finance Chart API (`query1.finance.yahoo.com/v8/finance/chart`). Transforms timestamp and quote arrays into EastMoney comma-separated `klines` string format (`YYYY-MM-DD,Open,Close,High,Low,Volume,Amount...`).
- Implemented fallback level 2: Free empty response (`source: 'empty_fallback'`, `rc: 0`, empty `klines` array).

### 5. `functions/api/news.ts` (Created)
- Implemented global AI news search & aggregation Edge Function.
- Integrates SerpAPI (`SERPAPI_API_KEY`), Tavily (`TAVILY_API_KEY`), and Bocha AI Search (`BOCHA_API_KEY`).
- Integrates zero-config fallback sources: WallStreetCN 7x24 live flash news, EastMoney fast news, and CNBC RSS Feed.
- Implemented 2-char Bigram Jaccard title deduplication ($J > 0.6$).
- Implemented keyword relevance scoring (T1~T4 rules), category classification (`tech`, `macro`, `policy`, `earnings`, `ma`, `general`), and sentiment analysis (`positive`, `negative`, `neutral`).

### 6. `functions/api/social-sentiment.ts` (Created)
- Implemented US and global social sentiment aggregation Edge Function.
- Integrates Reddit (`r/wallstreetbets`, `r/stocks`, `r/investing`), X / Twitter cashtags (`$NVDA`, `$AAPL`), and EastMoney Guba / WallStreetCN community mentions.
- Implemented automatic fallback to Reddit `.json` public search endpoints and EastMoney/WallStreetCN community feeds when API keys (`X_BEARER_TOKEN`, `REDDIT_CLIENT_ID`, `SERPAPI_API_KEY`) are missing.
- Implemented quantitative sentiment algorithm outputting sentiment score (0~100), rating (`Extremely Bullish`, `Bullish`, `Neutral`, `Bearish`, `Extremely Bearish`), bullish/bearish/neutral ratios, 24h volume estimate, and top discussions list.

### 7. `src/services/api.js` (Updated)
- Updated `getDirectEastmoneyUrl(apiUrl)` to use `parseTicker` for multi-market quote and kline JSONP fallback requests.
- Exported `fetchQuote(secids)`, `fetchKline(secid, klt, lmt)`, `fetchNews(query, category, limit)`, and `fetchSocialSentiment(symbol, market, limit)`.

## Build Verification
- Ran `npm run build`: Succeeded in 23.16s with zero errors.
- Ran Node syntax check for `ticker.js`: Verified ticker parsing for SH, SZ, BJ, HK, US, JP, KR, TW, ETF, and Global Indices.
