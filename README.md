# Montra Fumbles

**The coins you sold too early on Montra, replayed on their real candles.**

[Live site](https://montrafumbles.pages.dev/) · [Source](https://github.com/ashanomage/montra-fumbles) · [montramarkets.xyz](https://montramarkets.xyz) · [@MontraXYZ](https://x.com/MontraXYZ)

![Montra Fumbles WANTED card](docs/screens/05-card.jpg)

## What it is

Montra Fumbles takes a public wallet and finds every 2026 Montra coin it sold too early. For each one it shows where you got in, where you got off, and how high the coin flew after you left. The biggest fumble becomes a 30 second film and a WANTED poster.

- Real candles: entry, exit and the true high after the sell, wicks included
- Left on the table: what that sale would have been worth at the top
- A verdict: who you were (Panic Seller, Sniper, Diamond Hands and more) and a Paper Hands Score out of 100
- A 30 second film in 9:16 or 16:9, plus a 1600x900 WANTED card for X and a 1080x1920 card for Stories
- A live leaderboard: most fumbled, biggest fumble and paper hands score

There is no wallet connection and no signature. The app reads public data only.

<p align="center"><img src="docs/screens/preview.gif" width="480" alt="Montra Fumbles film preview"></p>

<p align="center"><a href="https://github.com/ashanomage/montra-fumbles/releases/download/v1.0.0/montra-fumbles-chameleon-16x9.mp4">Watch the full film, 16:9, 30 seconds, MP4</a></p>

## The experience

| Landing | Pick your fumble | The film |
| --- | --- | --- |
| ![Landing](docs/screens/01-landing.jpg) | ![Pick your fumble](docs/screens/02-pick.jpg) | ![The film](docs/screens/03-film.jpg) |

| The verdict | The WANTED card | The board |
| --- | --- | --- |
| ![The verdict](docs/screens/04-verdict.jpg) | ![WANTED card](docs/screens/05-card.jpg) | ![Departures board](docs/screens/06-board.jpg) |

## How it works

1. **Check in a public wallet.** The app reads the wallet's 2026 trades from Montra's public indexer and groups every sell by coin.
2. **Pull the real candles.** For every coin sold, it loads the candle history and finds the true high after the sell, wicks included. No guesses, no smoothing.
3. **Price the fumble.** It compares your entry, your exit and the high after the sell, then calculates what the sale would have been worth at the top and what you left on the table.
4. **Pick a coin.** Each fumble gets its own film: bought, sold, then the run without you. The biggest is picked by default.
5. **Make the film.** The scene code is drawn on canvas at 30 fps, encoded with the device's hardware encoder through WebCodecs and muxed with the soundtrack by MediaBunny.
6. **Keep the score.** The verdict adds a persona and a Paper Hands Score. The card is a 1600x900 WANTED poster with the charges, the bounty and the NGMl stamp.

### The board

The leaderboard is a Cloudflare Pages Function backed by D1. When a wallet checks in, the server recomputes the fumbles with the same rules as the page, never trusting numbers sent by the browser, and stores the result. It ranks by total left on the table, the biggest multiple after a sell, and the paper hands score. A wallet is recomputed at most every 15 minutes.

## Support

The film is free, has no ads and renders on the device. The boarding pass at the bottom of the site accepts a tip on HyperEVM, Base, Ethereum, Solana or Bitcoin.

![Tip jar](docs/screens/07-tip.jpg)

## Stack

- React 19 and TypeScript
- esbuild for the static build
- Canvas 2D for the film and the WANTED card
- MediaBunny and WebCodecs for in-browser MP4 encoding
- qrcode-generator for the tip jar
- Cloudflare Pages Functions and D1 for the leaderboard
- Archivo, Instrument Serif, Inter and JetBrains Mono

## Run it locally

```bash
npm install
npm run build     # static output in dist
npm run dev       # dev server on http://localhost:5182
```

Any static host works for the site. The leaderboard needs Cloudflare.

## Deploy

```bash
npx wrangler d1 create montra-fumbles
# copy the database id into wrangler.jsonc
npm run build
npx wrangler pages deploy dist
```

The Pages Function lives in `functions/api` and binds to D1 as `DB`. Without the binding, the site still works and the board stays empty.

## Project structure

```
index.html            page shell and social meta
build.mjs             esbuild config, copies the assets
src/
  main.tsx            routing between landing, fumbles, film and result
  data.ts             sells to fumbles, candles, personas, paper hands score
  film.ts             the film scenes, layout and renderer
  mog.ts              memes, WANTED poster, sound cues
  ui.tsx              board, ticker, tip jar and shared UI
  audio.ts            score and sound
  synth.ts            sound design helpers
  encode.ts           frame by frame encode and mux
  exporter.ts         film and card export
  worker.ts           export worker
  draw.ts             shared canvas kit
  scenes.ts           shared backdrop and scene helpers
  style.css           the interface
assets/               fonts, memes, clips, meme audio, real photos, samples
functions/api/        board.ts (D1 leaderboard) and img.ts (logo proxy)
docs/DATA.md          data, leaderboard and privacy
docs/screens/         screenshots and the film preview
```

## Data and privacy

**No account, no cookie, no analytics, no API key. One thing is public by design: checked wallets appear on the leaderboard.**

- The site reads Montra's public API and public candle data.
- Checking a wallet publishes its address and the computed fumble stats to the public D1 board. The page says so before and after check in.
- The tip jar shows public wallet addresses. There is no payment processing and no card data.
- The repo includes one sample wallet snapshot for the demo button. No user data is committed.
- Nothing is signed and no wallet is connected.

Read the full note in [docs/DATA.md](docs/DATA.md).

## Credits and licences

The code is MIT licensed. The Montra name, logo and brand assets belong to Montra. Meme images, meme audio and clips belong to their creators and are used here as parody. Real photos are CC BY-SA via Wikimedia Commons:

- "McDonald's McDouble burger", CC BY-SA 3.0
- "PlayStation 5 and DualSense", CC BY-SA 4.0
- "Lamborghini Huracán LP 610-4", CC BY-SA 4.0
- "Cup of Coffee with foam", CC BY-SA 3.0
- "A roll of white embossed toilet paper", CC BY-SA 3.0

Photo page: [Wikimedia Commons](https://commons.wikimedia.org/).

## Tested

- The trader and holder demo wallets.
- The full fumble flow: check in, pick a coin, film, verdict, WANTED card and share text.
- A 30 second 16:9 export, attached to the release.
- The live leaderboard on Cloudflare with D1.
- No render server. The film is made on the visitor's device.

## Credits

<img src="docs/author.jpg" width="56" height="56" alt="@ash_anomage">

Built by [@ash_anomage](https://x.com/ash_anomage) for Montra.

Montra Fumbles is an independent community project and is not an official Montra product unless Montra says so.
