# MLV Tournament Cricket Auction — Design System

**Visual World:** Velvet Podium & Brass Marquee (Grand Symmetrical Gala Proscenium)
**Organizer:** MLV PG Service & Mess
**Seed Reference:** `seed:207aa8b85864030f`

## Color Palette & Tokens

| Token | Hex | Role |
| --- | --- | --- |
| `--velvet-ground` | `#0b0918` | Stage background & velvet curtain base |
| `--velvet-deep` | `#120b21` | Card & panel surface ground |
| `--velvet-plum` | `#1b0d2d` | Elevated panel & hover surface |
| `--crimson-plaque` | `#6b1523` | Active auction gavel plaque & badge field |
| `--crimson-bright` | `#b4193a` | Live status indicator & highlight border |
| `--gold-bright` | `#f6ce6c` | Primary action fills, headlines, active trim |
| `--gold-brass` | `#c99031` | Structural borders, proscenium frames, dividers |
| `--cyan-leader` | `#22d3ee` | Leading building ring, glow, next-step focus (`#67e8f9` stroke) |
| `--ivory-ink` | `#f6f1e2` | Primary body copy & scoreboard numerals |
| `--ivory-muted` | `#cab6a6` | Supporting labels & metadata |

## Typography

Self-hosted locally in `public/fonts/`:
- **Display & Scoreboard:** `Barlow Condensed` (600, 700, 800) paired with tabular numerals (`font-variant-numeric: tabular-nums`) for all purse balances, lot numbers, and `+100` bid counters.
- **UI Body & Controls:** `Plus Jakarta Sans` (400, 500, 600, 700).

## Layout & Portals

- **Desktop Proscenium Stage (`>= 1024px`):** Fixed `1376 / 768` responsive container-query (`100cqw`) stage featuring left Bid Ladder & Log, center Gold Proscenium Arch + Nameplate Ribbon, right Crimson Gavel Bid Plaque (`+100` increments), and bottom 5 Building Purse Horizon Plaques.
- **Mobile & Tablet (`< 1024px`):** Vertically stacked spotlight lot card, gavel bid plaque, collapsible navigation bar, bid history log, and building purse cards.
- **Consistent Multi-Portal Architecture:** Shared `StageHeader` across `/register`, `/bidder`, `/admin`, and `/squads`; distraction-free fullscreen mode on `/projector`.

## Plate Assets (`public/assets/plates/`)

Custom raster plates used across the stage and team cards:
`velvet-curtain-texture.png`, `tournament-crest.png`, `arch-crown.png`, `arch-pillar-left.png`, `arch-pillar-right.png`, `nameplate-ribbon.png`, `gavel-medallion.png`, `leading-crest-mini.png`, `next-bid-crest.png`, `team-crest-1.png` through `team-crest-5.png`, and `player-portrait.png`.
