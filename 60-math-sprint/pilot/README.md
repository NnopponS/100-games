# Math Sprint Classic — free head-to-head preview

By **Worapon Sangsasri (NnopponS)** · [100 Games Arcade](https://100-games.pages.dev/) · [Play the original Classic](https://100-games.pages.dev/60-math-sprint/)

## Play

Open `60-math-sprint/pilot/index.html` after extracting the ZIP. It works offline without an install or account. Start a race; Player 1 uses **Q W E R**, Player 2 uses **U I O P**. Both can also click or tap their answers. The score and best streak belong to each lane. Take another shot with Rematch, which deals a new question sequence.

This is a local two-player reference, not internet matchmaking. The ZIP also carries the unchanged single-player game at `60-math-sprint/index.html` with its required shared scripts. No other games are bundled.

## Rules integration

- Each seat starts on the same 60-second match clock. Each miss deducts two seconds from that seat only and clears its streak. A correct answer scores `10 + 5 × tier + 2 × min(previous streak, 10)`; tier is zero-based. Equal final scores tie.
- Classic Solo increases difficulty with time. **This duel preview uses question index instead**: tier increases after questions 8, 16, and 24. Faster answers or time penalties do not alter the deck or answer-choice order. Players see the same question and slots at the same index.
- Use the same opaque seed and rules version for each seat. The shared module runs in Node.js: `const rules = require('./rules.js')`. `createSeat(seed)` initializes state. Release the current `{index, text, choices, level}` to that seat. Keep the seed, future questions, and solutions server-side. The JS-only local demo contains everything by design; do not use it as the authoritative multiplayer client.
- On receipt of an answer, pass `{index, choice}` (zero-based choice slot) and elapsed milliseconds from the **server** match start into `submit(seat, input, elapsedMs)`. Use the new seat only when `ok` is true. The server should own timing and score; never accept the score, seed, or timestamp from a client. Correct / incorrect feedback lasts 160 / 420 ms. The server may release the next question at `nextAt`.
- End a seat when `remaining(seat, elapsedMs) === 0`. Use `result(seat)` for final score, accuracy and streak. Confirm the result screen matches these server totals before opening the pilot.
- Fast check: `node --test 60-math-sprint/pilot/rules.test.cjs` from the ZIP root. For a reproducible first heat, open `pilot/index.html?seed=CASTRO-CLASSIC-01` over a local HTTP server. The first equation is **9 − 3**, answer-slot values **16, 7, 6, 2**. Two correct tier-one answers score **22**. A miss leaves score unchanged and subtracts **2 s** from that seat.

The hosted two-player build is a separate integration and still needs review. Free play only for this pilot. Retain the original MIT license and creator credit with a link to 100 Games Arcade.
