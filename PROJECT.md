# Google Flights Door-to-Door

## 1. Project goal

Build a Chrome extension that improves Google Flights by adding the **estimated airport transfer cost and time** to/from the relevant city centre.

Example:

> Google Flights: Berlin → Lisbon, €87 flight  
> Extension: +€4.60 / ~66 min airport transfer

The purpose is to make airport choice more meaningful. A cheap flight to an inconvenient airport should not look artificially cheap.

Extension calculates additional transfer time/value based on both airports of the flight.

This is **not** intended to be a precise trip planner. Transfer prices and durations are estimates based on available sources and should never be presented as guaranteed real-time values.

---

# 2. Core architecture

The project has three distinct systems:

1. **Chrome Extension**
   - Runs on Google Flights.
   - Detects airports.
   - Looks up transfer data at Transportation Knowledge Base.
   - Displays estimated transfer cost/time.
   - Does not make LLM calls.

2. **Transportation Knowledge Base**
   - Structured city/airport/transfer data.
   - Contains source/provenance information.
   - Initially stored as JSON.
   - Later moved to a remote database.

3. **Research Worker**
   - Runs manually or periodically.
   - Researches and verifies transfer information.
   - Uses web search + one chosen LLM.
   - Has strict cost limits.
   - Updates the Transportation Knowledge Base.

Conceptually:

```text
                 OurAirports
                      ↓
             city/airport selection
                      ↓
                Research Worker
             ↙        ↓        ↘
          Tavily     LLM     Google Routes
             ↘        ↓        ↙
          Transportation Knowledge Base
                      ↓
                     API
                      ↓
             Chrome Extension
                      ↓
                Google Flights
```

The architecture should remain simple. Do not add abstractions or infrastructure that are not needed for the MVP.

---

# 3. Initial coverage strategy

## 3.1 Initial scope

Start with approximately **100 major cities worldwide**, with a **Europe-first bias**.

The selection is **city-oriented, not airport-oriented**.

A city can have multiple relevant airports.

For example:

```text
London
  ├── LHR
  ├── LGW
  ├── STN
  ├── LTN
  └── LCY
```

Therefore:

> **100 cities does not mean 100 airports.**

The resulting airport dataset may contain substantially more airports.

The exact initial 100-city list should be finalised before the large research run.

Later phases can progressively add more cities and airports.

## 3.2 OurAirports

Use **OurAirports** as an upstream source for discovering/selecting airports.

Do **not** store the complete OurAirports database.

Instead:

```text
OurAirports
    ↓
select cities/airports we support
    ↓
our own airport dataset
    ↓
research
```

OurAirports is an input dataset, not the product's source of truth.

Reference:

https://ourairports.com/data/

When coverage expands, select more airports/cities from OurAirports and research them.

---

# 4. City-centre reference

Every supported city has one canonical **city-centre reference point**.

The reference should balance three criteria:

1. **Landmark**
   - recognisable as a central landmark.

2. **Local urban transport hub**
   - important for local/city transport, not merely an intercity railway station.

3. **Airport-transfer relevance**
   - a common destination or connection point for airport trains, buses, shuttles, etc.

No single criterion is sufficient.

Example:

> Berlin → Alexanderplatz

Alexanderplatz is preferable to Berlin Hauptbahnhof because it is both a recognisable landmark and a major local urban transport hub, while also being relevant to airport connections.

## Data model

Keep this simple:

```text
city
- name
- city_centre_name
- city_centre_latitude
- city_centre_longitude
- city_centre_selection_reason
```

The city-centre reference is stored in our database so that it can be changed later.

---

# 5. City → airport → transfer model

The data should be conceptually organised around:

```text
City
  ├── city centre
  │
  └── airports[]
          └── modes_of_transfer[]
```

For example:

```text
Berlin
  city centre = Alexanderplatz

  BER
    ├── S-Bahn
    ├── Airport bus
    └── Taxi
```

This is preferable to repeating the city-centre definition inside every transfer record.

For a city with multiple airports:

```text
London
  city centre = [canonical reference]

  LHR
    ├── Elizabeth Line
    ├── Heathrow Express
    └── Taxi

  LGW
    ├── Thameslink
    ├── Gatwick Express
    └── Taxi

  STN
    ├── Stansted Express
    └── Taxi
```

---

# 6. MVP transfer scope

The MVP only covers:

> **airport ↔ city centre**

Both ends of a flight count:

```text
origin city centre
      ↓
origin airport

FLIGHT

destination airport
      ↓
destination city centre
```

Do not support arbitrary neighbourhoods, hotels, homes, etc. yet.

---

# 7. Transfer options

A city/airport pair may have multiple transfer options.

Example:

```text
BER → Alexanderplatz

Train
Airport bus
Shuttle
Taxi
```

The database stores multiple options.

The extension chooses one according to the user's preference.

### Default

**Cheapest**

### Future preferences

- Cheapest
- Fastest
- Most comfortable
- Shuttle / airport bus
- Train / metro
- Taxi

MVP should implement the cheapest default and a basic ability to select another available option.

Keep the preference system simple.

---

# 8. MVP data model

Keep the model deliberately simple.

Conceptually:

```text
city
- name
- city_centre_name
- city_centre_latitude
- city_centre_longitude
- city_centre_selection_reason

airport
- code
- name
- city
- latitude
- longitude

transfer
- airport
- city
- mode
- provider
- price
- currency
- pricing_model
- passenger_limit
- duration_minutes
- source_url
- source_name
- last_verified_at
- status
```

## Pricing model

Public transport:

```text
pricing_model: per_person
```

Taxi/private vehicle:

```text
pricing_model: per_vehicle
passenger_limit: 4
```

Example:

```text
price: 60
currency: EUR
pricing_model: per_vehicle
passenger_limit: 4
```

Use `passenger_limit`, not `capacity`.

Passenger-count calculations are a future feature. MVP does not attempt to optimise pricing based on the number of travellers.

### Future note: passenger count

When passenger count is eventually known, per-person and per-vehicle prices can be compared more intelligently.

For MVP, leave this problem unresolved rather than introducing complicated pricing rules.

---

# 9. Duration

For MVP, transfer duration means:

> **estimated typical airport-to-city-centre transportation journey duration.**

It is not a guaranteed travel time.

Do **not** currently collect/model:

- airport walking time;
- walking to the station;
- waiting time;
- security/baggage time;
- terminal transfers;
- train frequency;
- detailed night/day schedule differences;
- traffic prediction;
- flight arrival time;
- personal address.

These are known limitations.

Actual transfer time can vary considerably depending on schedules, time of day, airport size, terminal, traffic, etc.

Future versions may improve this, but MVP should not.

---

# 10. Estimates and uncertainty

All transfer prices and durations should be treated as **estimates**.

Even an official source saying "35 minutes" does not mean a particular user's journey will take exactly 35 minutes.

The purpose of the data is to provide a useful comparison:

> "Does this flight remain attractive once I account for getting between the airport and the city?"

It is not intended to provide guaranteed real-time journey planning.

Do not introduce confidence scores or complicated uncertainty models in MVP.

---

# 11. Taxi and Google Routes fallback

Taxi is one supported transfer option.

Google Maps/Google Maps Platform can sometimes provide useful driving/taxi information, but Google Maps should be treated as a **fallback**, not the primary source of transfer pricing.

Do not scrape Google Maps.

Where appropriate, use an official Google Maps Platform / Routes API.

Google Routes can provide:

- driving duration;
- distance;
- routing information.

If a reliable taxi fare is available from a source:

```text
mode: taxi
price: ...
duration: ...
```

If only driving time is available:

```text
mode: car
price: null
duration: ...
```

Do not invent a taxi price.

Google Routes is primarily a fallback/sanity-check for MVP, especially when public-transport information is unavailable.

---

# 12. Source and provenance

Every researched transfer should retain its source.

Preferred hierarchy:

1. Official airport website
2. Official city transport authority
3. Official rail/bus/airport-transfer operator
4. Reputable transport/travel source
5. Google Routes as routing fallback
6. Other sources when necessary

At minimum store:

```text
source_url
source_name
last_verified_at
```

The research worker must never invent unsupported prices or durations.

If a source does not provide a price:

```text
price: null
```

rather than guessing.

## Source status

Keep a simple status field:

```text
status:
  active
  unavailable
  needs_review
```

If a known transfer disappears, do not silently delete it. Mark it unavailable or needing review and attempt to find a replacement source.

Do not build a complicated version-history system in MVP.

---

# 13. Transportation Knowledge Base

Think of the data as a **Transportation Knowledge Base**, not merely a collection of JSON files.

Conceptually:

```text
Cities
Airports
City-centre references
Transfer options
Sources
Research metadata
```

The knowledge base is maintained independently of the Chrome extension.

---

# 14. Phase 1 — JSON

Phase 1 uses local JSON.

Possible structure:

```text
data/
  airports.json
  cities.json
  transfers.json
```

This is useful for:

- development;
- testing;
- initial experiments;
- easy inspection;
- sharing the project with Codex/Claude Code.

The extension can bundle/read this data.

### Development note

If bundled JSON changes in an unpacked Chrome extension, reload the extension during development so the updated files are picked up.

This JSON approach is for **Phase 1**, not the desired long-term public architecture.

---

# 15. Phase 2 — remote knowledge base

Once the extension is usable by other people, move the source-of-truth data to a remote database.

Target architecture:

```text
Research Worker
      ↓
Remote Database
      ↓
Small API
      ↓
Chrome Extension
      ↓
Local cache
```

The extension should not query the database for every Google Flights result.

Instead, it should cache transfer data locally and periodically check/download updates.

## Hosting direction

Use **Supabase/PostgreSQL** initially.

Reasons:

- managed PostgreSQL;
- API available;
- low operational overhead;
- suitable for a hobby project;
- useful for future projects;
- avoids managing a production Postgres server ourselves.

Supabase Free should be sufficient for the initial project.

Reference:

https://supabase.com/pricing

Local development can still use PostgreSQL in Docker.

Do not self-host production Postgres simply to save a small amount of money; the operational/security burden is not worth it for this hobby project.

---

# 16. Research Worker

The research worker is a separate program/service.

It periodically researches and updates the Transportation Knowledge Base.

It should support:

- manual runs during development;
- initial bootstrap research;
- periodic monthly runs later.

It must never be part of the Chrome extension's normal runtime.

Keep the worker simple.

---

# 17. Initial research flow

For each selected city/airport:

```text
1. Get airport/city information
       ↓
2. Identify city-centre reference
       ↓
3. Search for airport ↔ city-centre transport
       ↓
4. Prefer official transport sources
       ↓
5. Identify relevant transfer modes
       ↓
6. Extract price + duration + mode + provider
       ↓
7. Store source information
       ↓
8. Use Google Routes fallback where useful
       ↓
9. Validate structured result
       ↓
10. Save to Transportation Knowledge Base
```

Research both directions where needed:

```text
airport → city centre
city centre → airport
```

The MVP does not need detailed schedule/direction modelling beyond the basic airport/city transfer.

---

# 18. Research task should be explicit

The worker should not simply ask an LLM:

> "Research BER."

Instead, the worker should provide a specific structured research task.

Example:

```text
Airport:
BER

City:
Berlin

City centre:
Alexanderplatz

Research task:
Find reliable airport ↔ city-centre transfer options.

For each option return:
- mode
- provider
- price
- currency
- pricing model
- typical duration
- source URL
```

The LLM's job is primarily:

> **web research + extraction + interpretation**

not inventing the research task itself.

This should improve reliability and cost.

---

# 19. Recurring research flow

The first research run is expected to be more expensive because sources need to be discovered.

Later runs should reuse existing knowledge.

```text
Airport
  ↓
Existing transfer records?
  ↓
Existing source URLs?
  ↓
Is data due for verification?
  ├── No → skip
  └── Yes
        ↓
     Check known sources
        ↓
     Did relevant information change?
        ├── No → update verification timestamp
        └── Yes
              ↓
          re-extract data
              ↓
          validate
              ↓
          save
```

If a source disappears:

```text
known source unavailable
        ↓
new web search
        ↓
find replacement
        ↓
update knowledge base
```

The main mechanism for keeping recurring research cheap is **reusing known sources instead of performing broad discovery searches every time**.

---

# 20. Research frequency

Use **monthly research** as the initial recurring schedule.

Do not start with weekly research.

The worker should eventually be able to distinguish between sources/data that need more frequent checking and those that do not, but this is not necessary for MVP.

For now:

> monthly verification is sufficient.

---

# 21. Web search — Tavily first

Use **Tavily** as the first web-search provider.

The worker calls the Tavily API; the browser extension never does.

Conceptually:

```text
Research Worker
    ↓
Tavily search
    ↓
relevant results/pages
    ↓
LLM extraction
```

Keep the Tavily API key server-side.

Reference:

https://www.tavily.com/pricing

---

# 22. LLM provider

The research worker should use **one chosen LLM provider**.

For the first experiment, compare:

```text
Tavily → OpenAI
```

with:

```text
Tavily → Anthropic
```

using the same inputs and output schema.

Measure:

- cost per airport;
- correctness;
- missing transfer options;
- hallucinations;
- source attribution;
- structured-output reliability;
- need for second research passes.

Then choose one provider for normal operation.

There is no need to maintain a production architecture supporting both providers.

---

# 23. Research budget controls

The worker must have hard limits.

For example:

```text
MAX_RUN_COST=1.00
MAX_AIRPORTS=...
MAX_SEARCHES=...
MAX_LLM_CALLS=...
```

The worker should stop safely when the budget is reached.

Targets:

### Initial experiment

Approximately:

> **€5 maximum**

### Recurring research

Target:

> **≤ €1 per run**

This is a target, not a guarantee.

Recurring cost should be reduced by:

- reusing known sources;
- checking known URLs before broad search;
- researching only changed/missing data;
- using an appropriate cheap model;
- caching where useful;
- avoiding unnecessary LLM calls.

---

# 24. No runtime LLM calls

The LLM is used by the research worker:

```text
monthly
```

or manually during development.

It is **not** called when a user opens Google Flights.

The extension runtime should remain deterministic:

```text
Google Flights
    ↓
extract airport codes
    ↓
local transfer lookup/cache
    ↓
display result
```

---

# 25. User-facing MVP

When Google Flights displays a flight:

1. Detect the relevant airport(s).
2. Look up origin/destination city and transfer data.
3. Select the user's preferred transfer option.
4. Default to cheapest.
5. Add estimated transfer cost/time to the flight result.

Conceptually:

```text
Flight: €87
Transfer: +€4.60 / ~66m
-------------------------
Total: €91.60 / +66m
```
or

```text
Flight: €87
Transfer to: +€2.50 / ~40m
Transfer from: +€2.10 / ~26m
-------------------------
Total: €91.60 / +66m
```

The UI should make clear that the transfer information is estimated.

The exact UI should follow the existing extension implementation and Google Flights layout.

---

# 26. Future features — leave room, don't implement now

## Passenger count

Later, Google Flights passenger count could be used for pricing.

For example:

```text
public transport:
€5 × passengers

taxi:
€60 / passengers
```

subject to `pricing_model` and `passenger_limit`.

For MVP, leave this problem unresolved rather than introducing complicated pricing rules.

## Stale-data warning

Later:

```text
fresh → normal
stale → small warning
very stale → update/research
```

For MVP, only store `last_verified_at`.

## Time-of-day awareness

Future versions could account for:

- night vs daytime;
- operating hours;
- schedules;
- different journey durations.

Do not collect this data now.

## True door-to-door timing

Future versions may include:

- airport walking;
- waiting;
- terminal transfers;
- schedule matching;
- baggage/security;
- other realistic delays.

Do not collect this data now.

## More destinations

Eventually:

```text
airport ↔ city centre
```

could become arbitrary destination routing.

Do not build that yet.

---

# 27. Suggested repository direction

Follow the existing repository rather than imposing an elaborate architecture immediately.

Conceptually:

```text
src/
  extension code

data/
  airports.json
  cities.json
  transfers.json

research/
  worker
  prompts
  schemas

tests/
  Google Flights fixtures
  transfer-data tests
```

Phase 2 can add/replace JSON with the remote database/API.

Do not over-engineer the repository before the research experiment proves the concept.

---

# 28. Testing priorities

The existing local Google Flights-like HTML fixture should remain useful for testing DOM behaviour.

Prioritise:

- airport detection;
- dynamic Google Flights DOM changes;
- multiple flight result rows;
- multiple airports serving the same city;
- missing transfer data;
- multiple transfer options;
- cheapest-option selection;
- user preference selection;
- malformed/partial data;
- JSON loading.

Research-worker tests should separately validate:

- structured output;
- no hallucinated values;
- source preservation;
- missing values;
- budget limits;
- repeated/idempotent research.

---

# 29. Immediate roadmap

## Phase 1 — Extension + local JSON

- [ ] Review/refactor the existing extension.
- [ ] Make Google Flights airport detection reliable.
- [ ] Define the simple JSON schema.
- [ ] Add a small manually curated transfer dataset.
- [ ] Support multiple transfer options.
- [ ] Default to cheapest.
- [ ] Add transfer preference setting.
- [ ] Keep/expand fixture-based testing.
- [ ] Display estimated transfer cost/time in Google Flights results.

## Phase 1.5 — Research experiment

Before researching all 100 cities:

- [ ] Select 5–10 representative European airports/cities.
- [ ] Implement a small research worker.
- [ ] Connect Tavily.
- [ ] Test OpenAI and Anthropic using the same inputs/schema.
- [ ] Compare quality and cost.
- [ ] Test Google Routes fallback.
- [ ] Track actual cost.
- [ ] Verify whether the €5 initial budget is realistic.
- [ ] Verify whether recurring research can realistically stay below €1/run.

This experiment is the important validation step before large-scale automated research.

## Phase 2 — Initial knowledge-base bootstrap

- [ ] Finalise the initial ~100-city selection.
- [ ] Select relevant airports for those cities from OurAirports.
- [ ] Run initial research with strict budget controls.
- [ ] Review a sample manually.
- [ ] Populate the JSON knowledge base.
- [ ] Improve the worker based on real failures.

## Phase 3 — Remote knowledge base

- [ ] Move source-of-truth data to Supabase/PostgreSQL.
- [ ] Add a small API layer.
- [ ] Add extension-side local cache.
- [ ] Add periodic data refresh.
- [ ] Keep JSON export/build path if useful.
- [ ] Move the research worker to monthly execution.

## Phase 4 — Expansion

- [ ] Add more cities.
- [ ] Add more airports serving supported cities.
- [ ] Improve source verification.
- [ ] Add stale-data handling.
- [ ] Add additional transfer preferences.
- [ ] Consider passenger-count pricing.
- [ ] Consider improved door-to-door time modelling.

---

# 30. Non-goals for the MVP

Do **not** build:

- a full airport database;
- arbitrary destination routing;
- personalised home-to-airport routing;
- detailed walking-time modelling;
- schedule-aware journey planning;
- traffic-aware travel-time prediction;
- passenger-count optimisation;
- complex pricing engines;
- an LLM-powered runtime extension;
- a large production backend before the research experiment proves the concept.

The MVP should answer one question:

> **Can we reliably identify the airport, find useful airport ↔ city-centre transfer data, and add it to Google Flights cheaply and accurately?**

Everything else comes later.

---

# 31. First experiment

The first meaningful milestone after the architecture is implemented is **not researching all 100 cities**.

It is:

> Research 5–10 representative airports/cities and measure whether the system actually works.

The experiment should produce:

- real transfer records;
- real sources;
- actual search count;
- actual LLM usage;
- actual cost;
- quality assessment;
- failures/edge cases;
- a decision on the preferred LLM provider;
- a decision on whether the €5 initial budget is realistic;
- a decision on whether the ≤€1 recurring target is realistic.

Only after this experiment should the large initial research run begin.
