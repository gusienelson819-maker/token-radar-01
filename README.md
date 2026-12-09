# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/gusienelson819-maker/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/gusienelson819-maker/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: 200 pre-token protocols ranked by implied value, with a
dark console dashboard, per-protocol factor breakdowns and 8-step farm plans.

The model (radar-2) scores every protocol with one function of the sealed
snapshot: `implied = TVL x 0.25 x damped-momentum x maturity x category premium
x chain breadth`. Weekly momentum is sqrt-damped so one whale deposit cannot
double a claim; category premium reflects how much of TVL a future token could
claim (perps 1.35, lending/CDP 1.25, DEX 1.20, bridges 0.70); breadth adds 2%
per extra chain up to +12%. Each row carries a confidence score for how much
of its input was actually observed. Live-token protocols are set aside with
their market caps, never mixed into the ranking.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
python3 tools/screenshots.py   # redraw the three dashboard screenshots
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=rpdmj0v0&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
