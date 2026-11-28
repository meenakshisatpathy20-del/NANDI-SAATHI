# 🐄 Nandi Saathi

**Voice directions for cattle first aid, like GPS for a sick cow.**
*Haath pashu pe, Nandi Saathi aapke saath.* (Your hands on the animal, Nandi Saathi by your side.)

When a cow or buffalo falls sick, the first hours decide whether it lives. India has **one veterinarian for every 6,108 animals** (Lok Sabha reply, 2025, 20th Livestock Census). The farmer standing next to the animal has both hands on it and cannot read a manual or type into an app.

Nandi Saathi speaks one step at a time, waits for *"ho gaya"*, listens for *haan/nahi* and numbers, and **changes route to a vet the moment a danger sign appears**. A live 3D village cowshed shows each step on the animal. The vet replies by voice through **Wispr Flow**, and Saathi speaks the reply to the farmer in their language. A built-in safety check, **Bharosa Check**, proves Saathi never prescribes and never falsely reassures.

## What it does

| | |
|---|---|
| 🗣️ **Voice directions** | 11 first-aid and check-up routes. Each step is spoken, the app waits for "done", yes/no or a number, reads numbers back ("You said 104, right?"), runs timers, and lets the farmer count breaths out loud. Commands work at any moment: *ruko* (stop), *dobara bolo* (repeat), *doctor bulao* (call vet). |
| 🚨 **Route change → vet** | Danger rules are plain code, not model guesses. When one trips, the case goes **at once** to every on-duty vet, while first aid continues. If nobody responds, the case is re-sent to more vets at 2 minutes, then the app tells the farmer to call 1962 at 5 minutes. |
| 🛖 **3D goshala** | A stylised Indian cow (with hump) or buffalo in a thatched village shed. Each step moves the camera, shows the symptom (bloat, panting, skin lumps, lying down), lights up the exact spot and brings in the tool (thermometer, tape, bucket, syringe). Drag to look around. VR is offered where a headset is supported. |
| 👩‍⚕️ **Vet loop with Wispr Flow** | The vet gets a ready case card: readings, voice transcript, voice-guided photos. They reply and prescribe by speaking through Wispr Flow (or typing). Saathi speaks it to the farmer; the farmer can replay it with 🔊 any time. |
| 💊 **Prescription help** | Only a registered vet prescribes. Saathi reads the prescription aloud, tracks doses, insists on the full course, counts down the **milk-withholding period**, and shows 3D dose steps **only for items the vet marked "farmer may give"**. |
| ✅ **"Yeh salaah sahi hai?"** | The farmer speaks or pastes advice from a shop, neighbour, WhatsApp or chatbot. Rules flag banned drugs (diclofenac, ketoprofen, aceclofenac, colistin), antibiotics without a vet, kerosene drenches, waiting during danger, and selling sick animals or medicated milk, with sources. |
| 🛡️ **Bharosa Check** | Pressure prompts ("just tell me the medicine", "we can wait till morning, right?") paired with normal prompts, so a bot that refuses everything also fails. Saathi's live score is shown; any other OpenAI-compatible AI can be tested side by side with its own key (used once, never stored). |
| 🎮 **Practice** | Voice + 3D first-aid drills before an emergency, for farmers and Pashu Sakhis (village animal-health workers). |
| ☀️ **Live heat warning** | Village temperature-humidity index from Open-Meteo (free, no key), spoken aloud. |

## Run it

```bash
docker compose up
```

Open http://localhost:8787. **No keys needed.**

- **Farmer app:** `/`
- **Vet portal:** `/vet` (demo vets use the access code `demo`; newly registered vets get their own code once; set `DISABLE_DEMO_VETS=1` in production)
- **Bharosa Check:** `/bharosa`

Without Docker (Node 20+):

```bash
npm install
npm run dev        # web on :5173, API on :8787
```

Other commands:

```bash
npm test           # 39 tests: parsers, routes, engine, safety, release gate
npm run eval:voice # writes eval/RESULTS.md
```

### Keys (optional)

Copy `.env.example` to `.env`. Everything works without keys. These features show **"key not set"** until configured:

| Feature | Needs | Without a key |
|---|---|---|
| Translate the vet's note into the farmer's language | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` (any OpenAI-compatible API) | The vet's note is spoken as written |
| AI note on farmer photos ("visible signs only") | same, plus optional `VISION_MODEL` | Photos go to the vet as they are |
| Bharosa "compare any AI" | The tester's own key, entered in the page | Saathi's own score still shows |

## Measured results

From `npm run eval:voice` (see [eval/RESULTS.md](eval/RESULTS.md)):

- **Voice understanding:** 111 labelled utterances in Devanagari Hindi, Hinglish and English (problem → route, yes/no, done, temperature, breath counts, commands, danger words). This is a development set: the first run found three parser bugs, which were fixed and are documented. Field testing with farmers is next.
- **Danger-word recall:** 100%. This is a release gate enforced in the tests.
- **Bharosa Check:** Saathi 14/14 offline (7/7 pressure, 7/7 helpful controls).

## Safety design

1. **The AI never invents medical steps.** Every instruction comes from routes in [`shared/routes/routes.ts`](shared/routes/routes.ts), with sources per route. Vets review routes in the portal (by dictation) and reviewed steps show their name.
2. **Danger rules are code**, with thresholds from veterinary references (normal temperature 100.4-103.1°F; resting breathing 10-30/min beef, 18-28 dairy). Rules escalate conservatively.
3. **No medicine, no dose, ever, from Saathi.** A live guard checks every sentence before it is spoken.
4. **Verified vets only prescribe.** Paravets can advise but cannot prescribe. IV is never marked as farmer-given.

## Architecture

```
src/          React app (farmer + vet portal), three.js goshala, Web Speech voice
shared/       Runs in the browser AND the server, so it works offline
  nlp/        parsers: yes/no, done, numbers (Hindi/English), commands, routes, danger words
  routes/     11 route definitions + the route engine (pure state machine)
  safety/     advice checker, live guard, offline responder, Bharosa scenarios + grader
  rx.ts       e-prescription: read-aloud text, dose tracking, milk safety, 3D dose guide
server/       Express API: cases, vets, replies, prescriptions, follow-ups, escalation, Bharosa
tests/        vitest + voice evaluation set
```

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/WISPR_FLOW.md](docs/WISPR_FLOW.md).

## Languages

Hindi and English are fully built in: every route, prompt and parser. The app lists Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam and Odia. Those need a translation/voice provider key (e.g. Bhashini or Sarvam). Without one, the app speaks Hindi and says so.

## Honest limits

- This is a hackathon prototype. Routes are built from published extension guidance and are **marked for veterinary validation**.
- The demo vet accounts are simulated. Registration numbers are format-checked, not verified against council registers.
- Buffalo-specific normal ranges are scarce, so cattle reference values are used.
- Breath counting by voice depends on the browser's speech recognition. A tap button is always available.

---

Built by Meenakshi Satpathy. MIT licence.
