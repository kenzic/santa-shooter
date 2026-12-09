# Sleigh Squadron: Night Before Krampus

An on-rails 3D shooter for the browser. Santa's sleigh, its eight reindeer and Rudolph out front fly through three missions. The sleigh's candy-cane blasters fire peppermint bolts, and Santa throws presents that work as bombs. Everything is built in code with Three.js: the models, the sounds and the music. There are no asset files.

**Play it:** https://kenzic.github.io/santa-shooter/

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run host       # same, reachable from a phone on your network
npm run build      # typecheck + production bundle in dist/
npm test           # unit tests (Vitest)
```

Every push to `main` runs the tests, builds the game and deploys it to GitHub Pages (`.github/workflows/deploy.yml`).

### Analytics

The live site uses Google Tag Manager. The container ID isn't in the source: the build reads it from the `VITE_GTM_ID` environment variable and only adds the tag to production builds when that variable is set. If you fork the repo or run it locally, no analytics code is included.

- **GitHub Pages:** set a repository variable named `VITE_GTM_ID` (Settings → Secrets and variables → Actions → Variables) and the deploy workflow passes it to the build.
- **Local test:** copy `.env.example` to `.env.local`, fill in the ID, then `npm run build && npm run preview`.

The ID still appears in the published page's HTML, like it does on any site using Google Tag Manager. The variable only keeps it out of the repo, so forks don't report to your analytics.

## Story

On Christmas Eve, Krampus seizes the North Pole and turns the workshop toys into his army. Santa has to break out, cross the stormy Atlantic and beat Krampus over the East Coast before sunrise.

| Mission | Setting | Secondary objective | Boss |
|---|---|---|---|
| 1. Escape the North Pole | Occupied workshop village, Ice Canyon, glacier gate | Free 5 caged elves | Nutcracker Colossus |
| 2. Across the Atlantic | Stormy night sea | Sink 4 coal tankers | The Kraken |
| 3. The East Coast | Coastal towns, harbor bridge, city skyline | 10 chimney deliveries | Krampus (coal zeppelin, then his black sleigh) |

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer | WASD / arrow keys | Left-thumb joystick |
| Blasters (tap); Star Topper (hold to charge, release to fire) | Space / J | FIRE |
| Throw a present-bomb (press again to detonate early) | K / B | 🎁 |
| Rudolph's nose laser: 3 seconds of piercing, heavy damage, then a 12-second recharge | V | NOSE |
| Reindeer roll (deflects shots, shakes off drones) | Q / E, or double-tap left/right | ROLL, or flick the stick |
| Boost / brake (uses Stardust) | Shift / C (or X) | BOOST / BRAKE |
| Pause (shows a controls reminder, plus invert-Y and sound toggles) | Esc / P | ❚❚ |

Switching to another tab or app, or clicking outside the window, pauses the game and silences all sound. The sound comes back when you return, and the game waits on the pause screen until you resume.

The brake is on C/X instead of Ctrl because Ctrl+W, pressed while steering, would close the browser tab.

**Presents:** the dotted arc and the ring show where the present will land, and they turn green when it will hit something. Fly high and lob presents to hit the bosses' bomb-only weak points.

## Debug URL flags

| Flag | Effect |
|---|---|
| `?level=1` (or 2, 3) | Skip the menus and start that mission |
| `&boss` | Start at the checkpoint just before the boss |
| `&d=4000` | Start at a given rail distance |
| `&god` | The sleigh can't take damage |
| `&debug` | Show hitboxes and FPS |
| `&bot` | Test autopilot that flies, shoots and bombs on its own; logs progress to the console |
| `&probe` | Exposes `window.__game` for scripted browser checks |
| `&mute` | No sound |
| `&nobloom` | Turn off the bloom post-process |

## Code layout

```
src/
  core/      Game (menus + state machine), World (one running mission), Input, Collision, save, Bot
  rail/      Rail: spline + frames; rail-local (d, x, y) <-> world
  player/    Santa's sleigh: movement box, roll, boost, health
  weapons/   blasters, Star Topper, present-bombs, landing predictor, enemy bullets
  entities/  Entity base, flight patterns, enemies and obstacles per mission
  bosses/    BossCore (pure phase logic), Boss base, Nutcracker / Kraken / Krampus
  levels/    LevelDef types, Timeline, mission1-3 (data: rail, events, briefing)
  env/       sky, weather, ground/ocean/city streaming per mission
  models/    procedural low-poly models (baked into vertex-coloured meshes)
  fx/        particle systems, explosions, screen shake
  audio/     synthesized SFX and a chiptune sequencer
  ui/        HUD, radio chatter, menus, touch controls, title backdrop
```

Each mission is mostly data: a timeline of `{at: distance, spawn | radio | section | checkpoint}` events. To retune pacing, edit `src/levels/missionN.ts`.

## Credits

The music arrangements use public-domain melodies: Deck the Halls, Jingle Bells (1857), God Rest Ye Merry Gentlemen, Shchedryk ("Carol of the Bells", 1916) and We Wish You a Merry Christmas. The reindeer names come from the 1823 poem *A Visit from St. Nicholas*. Krampus is a figure from Alpine folklore.

## License

MIT. See [LICENSE](LICENSE).
