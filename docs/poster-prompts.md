# Poster art prompts (for Google's image AI)

Each prompt makes **one image holding a 3×3 grid of nine posters** for one genre. Send me the images
(or drop them in the repo) and I slice them into the game with `scripts/slice_posters.py`.
The game writes the title, star names and faces on top, so the art must have **no text**.

## How to use

1. Paste the **base prompt** below, then **one style line** from a genre list.
2. Set the image to **portrait 2:3** if the tool lets you (otherwise portrait).
3. Keep the results you like; regenerate the rest. Two or three grids per genre is plenty to start.
4. Name each file `genre-style.png`, e.g. `horror-pulp.png`, so I know where it goes.

## Base prompt (paste first, every time)

> A 3×3 grid of nine different vertical movie poster illustrations, all the same size, each 2:3
> portrait, separated by thin straight white gutters. Every poster is a full-bleed illustration
> with NO text, NO letters, NO logos, NO credits, NO watermarks. Leave the bottom third of each
> poster calmer and darker (room for a title) and the top edge simple (room for names). Keep the
> nine posters clearly different from each other in scene, colour and composition. High detail,
> cinematic lighting.
> Genre and style:

Then add one of the lines below.

## Action
- 1980s hand-painted blockbuster poster: a lone hero silhouetted against an explosion, airbrushed sky, warm orange and teal.
- Modern photographic action key art: helicopters, collapsing bridges, city chases, motion blur, steel blue and fire.
- Spy thriller elegance: tuxedos and gun silhouettes, casino lights, rooftops at night, gold and black.
- Martial arts painted poster: dramatic poses, flowing robes, bamboo forests and temples, red and ink black.

## Drama
- Quiet prestige drama: a single figure at a window, soft natural light, muted earth tones, lots of negative space.
- Minimalist 1970s graphic poster: bold flat shapes and simple symbols (a chair, a hand, a door), two or three colours.
- Period piece oil painting: candlelit rooms, horse carriages, factories, harbours, rich painterly textures.
- Family story photography: kitchen tables, porches, road trips, golden-hour film grain.

## Romance
- Classic Hollywood romance painting: a couple about to kiss, sunset, rain-soaked streets, soft pastel glow.
- Modern indie romance: two people on a bench or a rooftop, city lights bokeh, warm pinks and blues.
- Period romance: ballrooms, letters, gardens, gowns, watercolour and gold leaf.
- Long-distance romance: split compositions, trains, airports, two windows, two cities.

## Comedy
- Bright cartoon-style comedy poster: exaggerated characters mid-chaos, confetti, primary colours.
- Ensemble comedy: a group of misfits lined up against a plain bright background, playful props.
- Road-trip comedy: a battered car in a desert, luggage flying, cheerful sky.
- Wedding and party comedy: cakes falling, champagne spraying, balloons, pastel chaos.

## Thriller
- Film noir: hard shadows, venetian blinds, a figure in a trench coat, black and white with one red accent.
- Modern conspiracy thriller: surveillance screens, an empty parking garage, cold green and grey.
- Hitchcock-style graphic poster: spirals, falling figures, stark two-colour design.
- Heist thriller: blueprints, vault doors, laser beams, a crew silhouetted, midnight blue and gold.

## Horror
- 1950s pulp B-movie painting: a giant creature looming over a tiny town, lurid greens and reds.
- Gothic horror: a mansion on a hill, a full moon, fog, crows, a candle in one window.
- Modern minimalist horror: one unsettling object (a doll, a door ajar, a phone) in an empty dark room.
- Folk horror: wheat fields, masks, a bonfire at night, pale washed-out daylight.

## Sci-fi
- 1970s space-opera painting: planets, starships, a figure on a cliff, vivid airbrushed nebulas.
- Cyberpunk neon: rainy megacity streets, holograms, magenta and cyan.
- Hard sci-fi: a lone astronaut, a huge station or a black hole, cold white and deep black.
- Retro-futurism: chrome rockets, robots, ray guns, 1950s optimism, pastel atomic style.

## Fantasy
- Epic fantasy painting: castles, dragons, armies on a ridge, golden light through clouds.
- Fairy-tale storybook illustration: enchanted forests, cottages, glowing mushrooms, soft watercolour.
- Dark fantasy: a cursed crown, ruined temples, a knight in the rain, deep purple and ember orange.
- Anime-film style: a girl on a hill above a floating city, big skies, painterly clouds.

## Extra looks to mix into any genre
Add one of these after the style line for even more variety:
- "in the style of a Polish poster-school painting, surreal and symbolic"
- "Art Deco, geometric gold lines, 1930s glamour"
- "Japanese woodblock print style"
- "Swiss modernist, flat geometric shapes"
- "faded 1960s offset print, halftone dots"
- "dramatic chiaroscuro oil painting"

## Tips
- Don't name real films or real actors: the tool often refuses, and the game adds your own cast's faces anyway.
- If the AI draws text, add: "absolutely no typography anywhere".
- If the nine panels are uneven, ask again: "nine equal panels in a perfect 3×3 grid".

## Masterpiece posters (4 per genre)

A film that wows both critics and audiences gets a masterpiece poster with a thin gold frame.
Make one 2×2 grid per genre with the base prompt below, then put the genre's four cell lines in order.
Slice with `python3 scripts/slice_posters.py GRID.png GENRE --cols 2 --rows 2 --masterpiece --name master`.

Base prompt:
> A 2x2 grid of four separate vertical movie posters (2:3), thin white gutters between them, no text, no letters, no logos, no borders. Each one is a legendary, award-winning film poster: museum-quality illustration, rich detail, dramatic lighting, strong central composition, room at the bottom third for a title. Top-left: … Top-right: … Bottom-left: … Bottom-right: …

(The full list of 32 cell lines is in the chat message that came with this file; copy them from there.)
