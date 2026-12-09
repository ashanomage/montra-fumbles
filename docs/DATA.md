# Data, leaderboard and privacy

Montra Fumbles has no account and no cookie. It reads Montra's public API in the browser. The leaderboard is the one place where data is stored, and it is public by design.

## What the site reads

| Source | Used for |
| --- | --- |
| `/api/config` | chain and protocol metadata |
| `/api/wallets/{wallet}/swaps` | every 2026 trade for the wallet |
| `/api/tokens/{token}` | coin name, symbol and logo |
| `/api/tokens/{token}/candles` | real OHLC candles to find the high after a sell |

All requests are reads. No key is needed and none is included.

## What is stored

| Place | What | Public |
| --- | --- | --- |
| Browser | Nothing. No cookie, no `localStorage`, no `sessionStorage`. | No |
| Repository | One sample snapshot for the demo button, `assets/samples/trader.json`. | Yes |
| Leaderboard (Cloudflare D1) | Wallet address, display form, total left on the table, biggest multiple, score, persona, sell count, updated time. | Yes |

Checking a wallet publishes it to the public board. The page says this before and after check in. The board is the product, so this is intentional, not a leak.

The server recomputes every fumble with the same rules as the page. It never trusts numbers posted by the browser. A wallet is recomputed at most once every 15 minutes.

## What is not stored

- No name, email or account.
- No IP address or device fingerprint in the app.
- No analytics or tracking script.
- No payment data. The tip jar only shows public wallet addresses and links to a wallet app.
- No API key.

Cloudflare, as the host, may keep standard request logs under its own policy. The app does not write any.

## Third-party calls

- Montra's public API for trades, tokens and candles.
- CoinGecko for tip jar prices.
- Public RPCs for tip jar balances.
- A small logo proxy (`functions/api/img.ts`) that fetches a public image URL, checks that it is an image under 3 MB, and returns it with CORS open. It is cached at the edge for a day and stores nothing.

None of these calls include a secret.

## Removing a row

There is no delete button. A row can be removed by the operator:

```bash
npx wrangler d1 execute montra-fumbles --command "DELETE FROM board WHERE wallet = '0x...'"
```

## If Montra asks where the data is stored

> Montra Fumbles is a static site that reads Montra's public API and public candle data in the browser. It has no accounts, no cookies and no analytics. The only stored data is the public leaderboard: the wallet address and the fumble stats we compute, kept in Cloudflare D1 and shown on the site. Checking a wallet is what publishes it, and the page says so. There are no API keys and no user data beyond those public wallet rows.
