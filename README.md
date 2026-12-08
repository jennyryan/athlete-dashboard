# Performance Lab

An interactive dashboard for college athlete strength, power and speed testing. The roster's positions, class years, heights and weights come from a real 2026 college football roster, but **every name is made up, photos are AI-generated faces of people who don't exist, and all test results are generated**. Jersey numbers, hometowns and schools are left out so no athlete can be matched to a real player.

- **Team:** leaderboards by test and position and the latest testing day's biggest gains, filterable by year or testing day
- **Athletes:** season rosters (an athlete can be on several), each searchable with the athlete's class that season and overall score
- **Athlete profile:** a trend chart with team and position averages, a radar profile and a first-vs-latest trend report
- **Testing sessions:** start a named session (dates, tests, roster and ad hoc athletes), see its progress at a glance, and log results in a spreadsheet-style grid; open and completed sessions are kept, plus Excel/CSV import with a preview
- **Tests:** edit units, "lower is better" and the range used for 0–100 scores

Built with Next.js 16, shadcn/ui, Recharts (via shadcn charts), Motion, Drizzle ORM and Postgres (Neon or the built-in local database).

## Run it locally

```bash
npm install
npm run db:setup   # creates tables and loads data/seed.json
npm run dev
```

Open http://localhost:3000. With no `DATABASE_URL`, data is stored in `./.pglite`, a local Postgres database that needs no account.

`npm run db:reset` wipes the database and reloads the seed data. Stop the dev server first, because only one process can open the local database at a time.

## Use Neon

1. Create a free project at neon.tech and copy its connection string.
2. Put it in `.env.local` as `DATABASE_URL=...`. See `.env.example`.
3. Run `npm run db:setup`.

To deploy, import the repo into Vercel and add a Neon database from its Storage tab (or set `DATABASE_URL` yourself), then deploy. Each Vercel build runs `npm run vercel-build`, which runs `db:setup` first: it applies new migrations and loads the seed into an empty database. There's no login, so anyone with the URL can view and edit the data.

## Scoring

A result's score is where it falls between the test's low and high values, scaled 0–100 and capped at both ends. For timed tests, where lower is better, the scale is flipped. Ranges come from the original sheet's "Test Set-up" tab. You can edit them on the Tests page.

## Rebuilding the seed data

`data/seed.json` is generated from `data/roster-2026.json` (position, class, height and weight only, in shuffled order):

```bash
npm run seed:roster   # regenerates names, avatars and test results
npm run db:reset
```

The generator gives each athlete a profile from their position group and body weight, plus yearly gains since they arrived (freshmen in summer 2026, 5th-years in summer 2022). Each athlete's latest body weight is their roster weight.

### Headshots

Seeded athletes are shown with AI-generated faces of people who don't exist, from [Generated Photos](https://generated.photos). On macOS:

1. On https://generated.photos/faces, filter for young-adult men and download faces (JPG, PNG or WebP) into `.headshot-candidates/` (git ignores it).
2. Optionally list the ones to use, one filename per line, in `.headshot-candidates/picks.txt`. Otherwise every image there is used, in filename order.
3. Run:

```bash
npm run seed:headshots   # saves public/headshots/<avatarSeed>.jpg and src/lib/headshots.json
```

Rerun it after `npm run seed:roster`, since new seed data has new avatar seeds. Athletes without a face, including anyone added in the app, get an illustrated avatar. Check Generated Photos' license for your use: its free faces require a link back to the site.

### From a testing spreadsheet

```bash
npm run seed:build -- path/to/sheet.xlsx
npm run db:reset
```

`scripts/build-seed.ts` reads the Data, Athlete Info and Test Set-up tabs. It anonymizes names, converts broad jumps from feet and inches to inches, stores `DNT` as "did not test", and skips rows whose date can't be read. **Keep the original spreadsheet out of git.** `*.xlsx` and `*.csv` are already ignored.

Assumption: lift results (bench, squats, power clean) are in kg, and body weight is in lb.
