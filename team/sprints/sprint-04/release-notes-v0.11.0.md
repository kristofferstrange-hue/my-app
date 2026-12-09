# Release notes — v0.11.0 (Sprint 04)

**Status: released to production on 2026-12-08** from `d74773d`. The previous release on
production was v0.10.1 (`234e284`).

Live app: <https://skillquest.eikeli.workers.dev>

---

## Norsk (bokmål)

### Hva er nytt?

**For barna**

- **Be om en konto.** Har du ingen konto? Trykk **Ingen konto? Be om en** på innloggingssiden.
  Velg et kallenavn, en PIN og et språk, og trykk **Send forespørsel**. En voksen må si ja før du
  kan logge inn.
- **Nytt spill: Jorden rundt.** Lær landene og hovedstedene i Europa, på 4 nivåer. Svarer du
  feil, viser kortet **Husk** riktig hovedstad og hvor i Europa landet ligger. Land som er lette å
  blande, som Slovakia og Slovenia, står ved siden av hverandre.
- **Nytt spill: Mønsterjakt.** Finn ut hva som kommer etterpå: tall som går opp eller ned,
  ganging, halvering, kvadrattall og figurer som gjentar seg. Spillet har 5 nivåer. Svarer du
  feil, viser **Slik kan du tenke** hoppene mellom tallene, eller biten som gjentar seg.
- **Matte opp til 100 og 1000.** Etter deling kommer tre nye nivåer: pluss og minus opp til 100,
  så med tierovergang, så opp til 1000. Forklaringen deler tallene i hundrere, tiere og enere.
- **Klær til Otto.** På **Premiene mine** kan du låse opp fem antrekk til Otto: stripete skjerf,
  livbøye, kikkert, kapteinshatt og piratlue. Velg ett med **Ta på**. Otto har det på seg på
  startsiden og i alle spillene. Ingenting kan kjøpes.
- **Snille beskjeder.** Når dagens premie-XP er full, sier appen at du fortsatt kan spille og gå
  opp i nivå. Resultatet sier også hvor mange svar som gikk for fort til å telle.

**Feil vi har rettet**

- På små mobiler med stor tekst deles ikke ord midt i lenger ("Premien/e", "Musi/kk"). Alt får
  plass uten at siden må rulles sidelengs.

### For de voksne

- **Forespørsler** står på admin-siden: **Forespørsler (N)**. Trykk **Godkjenn** for å lage
  kontoen med PIN-en barnet valgte, eller **Avvis** for å slette forespørselen. Se
  [admin-guiden](../../../docs/admin-guide.md#approve-or-reject-account-requests).
- En forespørsel som ingen svarer på, forsvinner etter 30 dager. Høyst 20 kan vente samtidig.
- Databasen får én ny, tom kolonne for Ottos antrekk (migrering 0006). Ingen data endres.

---

## English

### What's new?

**For the kids**

- **Ask for an account.** No account yet? Tap **No account? Ask for one** on the sign-in page.
  Pick a nickname, a PIN and a language, then tap **Send request**. A grown-up must say yes
  before you can sign in.
- **New game: World trip.** Learn the countries and capitals of Europe, on 4 levels. After a
  wrong answer, the **Remember** card shows the right capital and where the country is in Europe.
  Countries that are easy to mix up, like Slovakia and Slovenia, are shown side by side.
- **New game: Pattern hunt.** Find what comes next: numbers going up or down, times, halves,
  square numbers and repeating shapes, on 5 levels. After a wrong answer, **How to think** shows
  the jumps between the numbers, or the part that repeats.
- **Math to 100 and 1000.** After division come three new levels: adding and taking away within
  100, then with carrying and borrowing, then within 1000. The explanation splits numbers into
  hundreds, tens and ones.
- **Outfits for Otto.** On **My rewards** you can unlock five outfits for Otto: a striped scarf,
  a life ring, a telescope, a captain's hat and a pirate hat. Pick one with **Put on**. Otto
  wears it on the start page and in every game. Nothing can be bought.
- **Kind messages.** When today's reward XP is full, the app says you can still play and level
  up. The result also says how many answers were too fast to count.

**Fixes you may notice**

- On small phones with large text, words no longer break in the middle ("Premien/e",
  "Musi/kk"). Everything fits without scrolling sideways.

### For the grown-ups

- Requests are on the admin page: **Requests (N)**. Tap **Approve** to create the account with
  the PIN the kid chose, or **Reject** to delete the request. See the
  [admin guide](../../../docs/admin-guide.md#approve-or-reject-account-requests).
- A request nobody answers disappears after 30 days. At most 20 can wait at the same time.
- The database gets one new, empty column for Otto's outfit (migration 0006). No data changes.
  Rolling back to v0.10.1 is safe: Otto just shows no outfit until v0.11.0 is back.
