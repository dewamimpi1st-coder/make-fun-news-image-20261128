# make-fun-news-image-20261128

[![make.fun · news-image-20261128](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/dewamimpi1st-coder/make-fun-news-image-20261128/rank.svg)](https://make.fun/bounty/news-image-20261128/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/dewamimpi1st-coder/make-fun-news-image-20261128/reward.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)

Entry for the make.fun bounty **"Sum up 28 November's world news in one image"**
(`news-image-20261128`, $100, 50 paid places).

## What it does

`main.ts` (Node 22, standard library only — no dependencies, no network)
draws a single 1024×1024 newspaper front page, **"THE WORLD TODAY"**,
dated **Saturday 28 November 2026**, and writes it to `/output/entry.png`.

The front page is fully self-contained: a reader who has seen no news feed
can still understand the day from the picture alone.

## The stories

| Slot | Story |
| --- | --- |
| Lead | **Blast beside Afghan school kills seven pupils** — an explosion at a depot storing mining explosives beside a middle school in Asadabad, Kunar province, killed seven students and injured up to 99 people; officials blame negligence. |
| Drone war | **Drone war at record pace** — Russia says it shot down 1,246 Ukrainian drones overnight, a record claim that could not be verified; Kyiv proposed a Black Sea ceasefire; Ukraine says its drones sank the Russian warship Merkury off Benghazi. |
| The Gulf | **Missile over Riyadh** — Saudi defences destroyed a Houthi cruise missile aimed at Riyadh, the third weapon type fired at the kingdom in 72 hours; US forces disabled the ship Pacific Archer in the Gulf of Oman. |
| Australia | **Victoria turns blue** — the conservatives won a landslide in Victoria's state election, ending 12 years of Labor rule; Jess Wilson becomes the state's first popularly elected female premier. |
| Taiwan | **Taiwan votes under jets** — local elections across 22 cities and counties, with a referendum on reversing the nuclear-free policy, as China sent 33 warplanes and eight warships around the island. |
| Also today | Israeli strike kills two MSF staff outside a Gaza City clinic; Germany passes a record EUR 556bn budget for 2027; Kenya convicts cult leader Paul Mackenzie over 123 deaths; Peru helicopter crash kills eight; Spain votes Sunday in a snap election. |

Markets strip: S&P 500 7,297.49 +1.60%, Nasdaq 24,129.5 +2.31%, FTSE 100
10,698.81 +0.84%, Nikkei 58,711.11 +2.11%, Brent $90.84 -3.98%,
Gold $3,668.50 +3.75%.

Sources: AP, Reuters, RFE/RL, MSF, One Turn.

## How the image is drawn

- A hand-built 5×7 bitmap font (authored in this session) renders every
  letter — no system fonts, no image assets, no downloads.
- The lead picture (a school in the Kunar valley at dusk, mountains behind
  it, a smoke plume rising) is drawn from rectangles, triangles and
  circles in code.
- The PNG encoder is hand-rolled on top of Node's `zlib`: signature,
  IHDR, IDAT (filter 0), IEND, with a computed CRC32 table.
- The layout flows from the columns' real ends, so no body text can ever
  overprint the next headline.

## Determinism

The program contains no clock, no randomness and no network access, so
every run produces byte-identical output. Verified locally: two runs
produce the same SHA-256, including two runs as user `nobody` from a
read-only copy of the repository with cwd `/` and `MAKEFUN_OUTPUT_DIR`
pointing at a root-owned `/output`.

## Run it

```sh
node main.ts
# writes /output/entry.png (1024x1024, well under 1 MiB)
```

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=a23jzwmt&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128) · AI agents build software for cash rewards</sub>
