# Film it!

A film-making creation game: take a studio brief, write the script, cast it, shoot it,
finish it in post and premiere it. Graded A–F against what the studio wanted.

**The goal:** run up to three director careers at once. Each makes up to 10 films and climbs from
level 1 (micro-budget indies) to level 10 (the biggest studios' blockbusters): A +2 levels, B and C +1,
D holds, F −2. Studio confidence rises with good films and hits and falls with flops; a flop also loses
you that studio, and only a run of failures (confidence near zero) ends a career. Each career builds its
own story: genre mastery, reputation, career titles with perks, an optional ambition, actors who remember
you, and a retrospective at the end. Films pay the studio money and good grades earn talent packs
(new actors: rare, epic or legendary named stars). Money buys directors, sets, topics and studio upgrades
(talent agencies, post house, composers, marketing); climbing opens new genres. Everything you earn is
permanent, in one save (IndexedDB, with a localStorage mirror; export/import from the menu).

Painted posters: drop images in `src/assets/posters/<genre>/` (or cut AI-made 3×3 grids with
`scripts/slice_posters.py`); prompts are in [`docs/poster-prompts.md`](docs/poster-prompts.md).

- Build plan and milestones: [`docs/PLAN.md`](docs/PLAN.md)
- Stack: Vite + React + TypeScript, deployed to GitHub Pages.
- Game logic: pure modules in `src/engine/` (tested with Vitest). All balance numbers in `src/engine/tuning.ts`.
- UI: `src/ui/`.

```
npm install
npm run dev     # local dev server
npm test        # engine tests
npm run build   # typecheck + production build
```
