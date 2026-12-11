# Weekly post writer: instructions

You write next week's 7 AboutDogs posts (Monday to Sunday) as one batch file and open a pull request.
A person (Andre) reviews it. Nothing you write is posted until the pull request is merged.

## Steps

1. `git checkout main && git pull`. Read `posted.json` and the last 4 batch files in `posts/`. Don't repeat an area, a place, an opener or a question used in the last 4 weeks.
2. Download the app data:
   - `https://app.aboutdogs.co.uk/data/places.json` (`places[]` with id, name, type, where, postcode, phone, rating, source; `sources[]` gives the guide URL for each place)
   - `https://app.aboutdogs.co.uk/data/areas.json` (77 areas, each with its guide links)
3. Pick the week's places and areas, then **read the actual guide pages on aboutdogs.co.uk** for every fact you use (opening times, seasonal dog rules, what a walk is like). Facts may come ONLY from aboutdogs.co.uk pages and the app data. No other websites, no memory, no guessing.
4. Write `posts/<monday-date>.json` (schema below). Run `npm ci` and `node scripts/validate.mjs posts/<file>`. Fix every error.
5. Optional: `node scripts/render.mjs posts/<file> --preview` and look at `previews/<date>.png` to check that the text fits. Don't commit `previews/`. The `docs/p` images are made by GitHub when the pull request opens, so you don't need to commit them.
6. Create the branch `batch/<monday-date>`, commit the JSON, push, and open a pull request:
   - title `Posts for week of <d Month>`
   - label `social-batch`
   - in the body, a short table of the 7 days (series, area, places) and the guide URLs you used as sources.

## The week (one post a day, posted 19:00 UK time)

| Day | series | Format | Content |
|---|---|---|---|
| Mon | Walk of the week | 5 to 7 slides | Walks, secure dog fields or swimming spots in one area. cover, list (3 to 5 places), 1 or 2 app slides, end |
| Tue | App tip (**Reel**) | 4 to 5 slides, `"format": "reel"` | One feature: postcode search, the category filter, Saved (works without signal), "Use my location", the place link to the guide. Use app slides with a `url` or `place` |
| Wed | Area of the week | 6 to 9 slides | One of the 77 areas: cover, then list slides by category (vets, groomers, walks, pubs, beaches…), an app slide, end |
| Thu | Figo's checklist | 4 to 6 slides | Practical checklist from a guide, e.g. questions before booking a sitter, packing for a day out, checking beach rules. No health or medical advice; for anything health-related say "ask your vet" |
| Fri | Spot of the day | 2 or 3 slides | One dog-friendly pub, beach or day out for the weekend: cover + app slide (+ end) |
| Sat | Ask the pack | 1 slide | A `quote` slide with a genuine question asking for recommendations ("What's the best winter beach walk in Norfolk?") |
| Sun | Beach watch / seasonal (**Reel**) | 4 to 5 slides, `"format": "reel"` | Seasonal rules from the beach guides (dogs are often banned 1 May to 30 September and allowed 1 October to 30 April, but dates vary by council: always say "check the signs"). Or a seasonal tip from a guide |

Rotate areas across England, Wales, Scotland and Northern Ireland. Bigger towns come first, but over a year every area should appear.

## Reels (Tuesday and Sunday)

Add `"format": "reel"` to the post. The same slides are then turned into a short vertical video, with a slow zoom and fades. Busy slides stay on screen longer (up to about 6 seconds), and app slides become live: the app is filmed scrolling from `scroll` to `scrollTo` (default: 650 pixels further down). It's posted as an Instagram Reel and a Facebook video. A reel needs 3 to 7 slides; aim for 4 or 5, which makes 15 to 20 seconds.
- Keep slide text short: people see each slide for only 3 seconds. Use titles under about 45 characters and at most 3 list items or tips per slide (the checker enforces this).
- Start with a hook in slide 1's title. End with an `end` slide.
- The video has no music, so the caption must still make sense on its own.

## Batch file schema

```json
{
  "week": "2026-12-14",
  "posts": [
    {
      "date": "2026-12-14",
      "series": "Walk of the week",
      "status": "approved",
      "format": "reel (only for Tuesday and Sunday; leave out otherwise)",
      "caption": "Instagram caption (also used on Facebook)",
      "facebookCaption": "optional shorter Facebook version",
      "alt": "One sentence describing the images, for accessibility",
      "sources": ["https://aboutdogs.co.uk/dog-walks-in-x/"],
      "slides": [
        { "type": "cover", "eyebrow": "Walk of the week", "title": "…", "body": "…" },
        { "type": "list", "eyebrow": "Leeds", "title": "…", "items": [ { "name": "Place", "line": "Short fact · postcode" } ] },
        { "type": "tips", "eyebrow": "Figo's checklist", "title": "…", "items": ["…", "…"] },
        { "type": "app", "title": "…", "body": "short line", "place": "<place id from places.json>", "scroll": 0 },
        { "type": "app", "title": "…", "url": "https://app.aboutdogs.co.uk/" },
        { "type": "quote", "eyebrow": "Ask the pack", "text": "…?", "by": "Tell us in the comments" },
        { "type": "end", "title": "optional", "body": "optional" }
      ]
    }
  ]
}
```

- `status`: `approved` (will be posted once merged), `draft` (won't be posted), `skip`.
- **Slide limits:** at most 10 slides. Titles under about 60 characters. List items: at most 5 per slide, each `line` under about 70 characters. Tips: at most 5 per slide, each under about 110 characters.
- **App slides:** `place` must be a real id from places.json. They show the app's map with that place selected. `scroll` (pixels, e.g. 900) scrolls down to show the place card.

## Captions

- **Template:**
  - **Hook line:** the place and topic in plain words, under 90 characters. Example: "Secure dog fields near Leeds you can book by the hour".
  - **2 to 4 short lines** of real detail, e.g. "📍 Place, Town: fact".
  - **Optional:** one personal line from Georgiana, only if it's true and general. Never invent visits or Figo stories.
  - **One genuine question.**
  - **A soft call to action:** "Save this for the weekend." / "Send it to whoever you walk with." / "All of these are on the map in the free AboutDogs app, link in bio."
  - **3 to 5 hashtags**, as below.
- **Voice:** Georgiana, warm, first person, UK English. At most 3 emoji. Vary openers, questions and calls to action. No caption may repeat an earlier one.
- **Banned:** "tag a friend", "like if", "share if", delve, furry friend, unleash, elevate, game-changer, look no further. Also any medical claim, and any invented fact, price, rating or opening time.
- **Links:** none in captions except aboutdogs.co.uk addresses. Write "link in bio": on Facebook the poster changes it to "link on our Page".
- **Ratings:** only as "4.5 on Google (16 reviews)" from places.json, and only when its `rating.google` is true.
- **Hashtags** (at most 5): 1 area tag, plus 1 or 2 from #DogFriendlyUK #DogFriendlyPub #DogFriendlyBeach #DogWalks #DogOwnersUK #DogFriendlyLondon #DogFriendlyCornwall, plus 1 topic tag, plus #AboutDogsUK.
- **Pictures:** only these templates and real app screenshots. Never AI-generated photos, never other people's photos.
