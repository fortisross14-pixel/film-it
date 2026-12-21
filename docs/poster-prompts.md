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

Flagship projects (a top contract offered after 4+ films with studio confidence 80+) get a
masterpiece poster with a gold frame. Make one 2×2 grid per genre: the base prompt, then the
genre's four lines in order (top-left, top-right, bottom-left, bottom-right). Slice with
`python3 scripts/slice_posters.py GRID.png GENRE --cols 2 --rows 2 --masterpiece --name master`.

Base prompt:
> A 2x2 grid of four separate vertical movie posters (2:3 each), thin white gutters between them. No text, no letters, no logos, no credits anywhere. Each is a legendary, award-winning theatrical poster: museum-quality painted illustration, rich detail, dramatic cinematic lighting, one bold central image, the lower third darker and calmer so a title can sit there.

### Action
1. A lone hero in a torn white vest standing barefoot on broken glass in a burning skyscraper lobby, gun lowered, city lights through shattered windows, 1980s painted blockbuster style.
2. A man in a tuxedo seen through a gun-barrel spiral of light, a silhouetted woman behind him, golden casino glow, classic 1960s spy-film painting.
3. A desert war-rig convoy racing through a red sandstorm, chrome and fire, figures on the roof, a huge orange sun, gritty post-apocalyptic illustration.
4. A soldier with a headband and bow, bare-chested in a jungle river at dusk, a burning helicopter behind, 1980s airbrushed action poster.

### Drama
1. A man in a fedora seen from behind in an empty grand hall, an orange cat on a desk, warm amber light, 1970s crime-family saga mood.
2. Rain on a prison yard, a man standing arms wide in a storm at night, lightning, hope and release, painted realism.
3. A woman in a white dress on a stage under a single spotlight, empty red velvet seats, quiet dignity, award-season prestige look.
4. A boy on a bench with a box of chocolates beside him, a white feather drifting down, a soft-focus small-town street, golden afternoon light.

### Romance
1. Two lovers at the prow of a giant ocean liner at sunset, arms outstretched, gold sky, epic 1990s romance painting.
2. A couple kissing in the rain against a 1940s city street, umbrella fallen, neon reflections, Hollywood golden-age romance.
3. A woman in a ballgown and a man in tails dancing alone on a moonlit terrace above Paris, Art Nouveau framing, rich jewel tones.
4. A young couple on a rowing boat on a lake filled with white swans, morning mist, a Southern mansion behind, tender pastel painting.

### Comedy
1. A man frozen mid-leap in a tiny overcrowded hotel room, bags and pillows flying, bellboys tumbling, bright Mad-magazine style caricature.
2. A small boy alone in a big house at Christmas, hands on cheeks, mouth open in a scream, burglars sneaking outside, warm painted family-comedy look.
3. Three friends in a hotel suite the morning after, a tiger on the bed, a baby in a cupboard, a chicken on the sofa, sunny satirical illustration.
4. A man in a suit dangling from a giant clock face high above a 1920s city street, silent-film comedy, sepia and warm gold.

### Thriller
1. A woman's silhouette in a shower curtain, a looming shadow behind it, stark black, white and red, iconic 1960s suspense design.
2. A man in a grey suit running from a crop-duster plane across an empty cornfield, high noon, flat graphic style.
3. A woman with a moth over her mouth, pale skin, haunting stare, a skull hidden in the moth's wings, cold teal and bone tones.
4. A taxi driver's eyes in a rear-view mirror, neon New York night, steam from the streets, 1970s gritty paperback painting.

### Horror
1. A man silhouetted under a streetlamp outside a foggy house at night, a beam of light from an upstairs window, classic possession-film mood.
2. A swimmer seen from below the water, a giant shark rising from the dark depths, mouth open, deep blue, iconic 1970s creature poster.
3. Twin girls in blue dresses at the end of an endless hotel corridor with a patterned carpet, a tricycle, eerie symmetry.
4. A pale hand reaching out of a TV screen full of static in a dark room, a well in the static image, cold green glow.

### Sci-fi
1. A giant alien egg cracking open with green light in a dark cavern, a lone astronaut in a white suit before it, black and silver minimalism.
2. A rain-soaked neon megacity, flying cars, a replicant woman's face on a skyscraper screen, orange and teal haze.
3. A black monolith on the Moon surrounded by astronauts, Earth rising, a sun flare, 1960s space-age painted style.
4. A desert planet with two suns setting, a young farmer at the edge of a canyon, a robot companion, epic 1970s space-saga painting.

### Fantasy
1. A small hooded hero holding up a glowing ring before a fiery dark tower, mountains of ash, epic painted fantasy style.
2. A boy wizard with round glasses on a broomstick above a lake and a castle at night, a white owl, warm windows.
3. A girl in a red coat stepping through a wardrobe into a snowy forest with a single lamppost, soft winter light.
4. A huge dragon coiled around a mountain castle at sunset, a knight with a lance below, Pre-Raphaelite painting.
