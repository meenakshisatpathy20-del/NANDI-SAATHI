# 🐄 Nandi Saathi

**Voice directions for cattle first aid, like GPS for a sick cow.**
*Haath pashu pe, Nandi Saathi aapke saath.* (Your hands on the animal, Nandi Saathi by your side.)

When a cow or buffalo falls sick, the first hours decide whether it lives. India has **one veterinarian for every 6,108 animals** (Lok Sabha reply, 2025, 20th Livestock Census). The farmer standing next to the animal has both hands on it and cannot read a manual or type into an app.

Nandi Saathi speaks one step at a time, waits for *"ho gaya"*, listens for *haan/nahi* and numbers, and **changes route to a vet the moment a danger sign appears**. A live 3D village cowshed shows each step on the animal. The vet replies by voice through **Wispr Flow**, and Saathi speaks the reply to the farmer in their language. A built-in safety check, **Bharosa Check**, proves Saathi never prescribes and never falsely reassures.

**🌐 Live demo:** https://nandi-saathi-dpasdeduasa5c2gb.koreacentral-01.azurewebsites.net  ·  Vet portal: [/vet](https://nandi-saathi-dpasdeduasa5c2gb.koreacentral-01.azurewebsites.net/vet) (demo access code `demo`)  ·  Safety: [/bharosa](https://nandi-saathi-dpasdeduasa5c2gb.koreacentral-01.azurewebsites.net/bharosa)

## Try it in 60 seconds

Open the site and press **▶ Try the 60-second demo** on the welcome page. It creates a sample emergency and opens the vet's screen. Press **I'm on it**, click the reply box, hold **Ctrl+Win** (Mac: **fn**) and speak with **Wispr Flow**. The panel shows how many words you spoke and in how many seconds. Then open the farmer app: the reply is waiting, and Saathi reads it aloud.

## What it does

| | |
|---|---|
| 🗣️ **Voice directions** | 11 first-aid and check-up routes. Each step is spoken, the app waits for "done", yes/no or a number, reads numbers back ("You said 104, right?"), runs timers, and lets the farmer count breaths out loud. Commands work at any moment: *ruko* (stop), *dobara bolo* (repeat), *doctor bulao* (call vet). |
| 🚨 **Route change → vet** | Danger rules are plain code, not model guesses. When one trips, the case goes **at once** to every on-duty vet, while first aid continues. If nobody responds, the case is re-sent to more vets at 2 minutes, then the app tells the farmer to call 1962 at 5 minutes. |
| 🛖 **3D goshala** | A stylised Indian cow (with hump) or buffalo in a thatched village shed. Each step moves the camera, shows the symptom (bloat, panting, skin lumps, lying down), lights up the exact spot and brings in the tool (thermometer, tape, bucket, syringe). Drag to look around. **VR:** on a headset browser (e.g. Meta Quest) an Enter VR button appears; you stand on the floor beside the animal, facing the spot for the current step, and move with each step. Tested with Meta's WebXR emulator (IWER, Quest 3 profile). |
| 👩‍⚕️ **Vet loop with Wispr Flow** | The vet gets a ready case card: readings, voice transcript, voice-guided photos. They reply and prescribe by speaking through Wispr Flow (or typing). Saathi speaks it to the farmer; the farmer can replay it with 🔊 any time. |
| 💊 **Prescription help** | Only a registered vet prescribes. Saathi reads the prescription aloud, tracks doses, insists on the full course, counts down the **milk-withholding period**, and shows 3D dose steps **only for items the vet marked "farmer may give"**. |
| 📄 **Parchi padho** | Photograph a vet's paper prescription. Vision AI reads it, Saathi reads it aloud as **unconfirmed**, and it goes to a vet who corrects and confirms it in the portal. Only after confirmation: dose tracking and the 3D dose guide. Without a key, a clearly labelled sample prescription shows the flow. |
| 🧠 **On-device ML** | A Naive Bayes model (word + character n-grams) trained on augmented farmer phrases understands sentences without keywords, offline. When it picks the route, the farmer confirms first ("Is this bloat?"). With a key, an LLM can also choose a route, but only from our list, never advice. |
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
npm test           # 58 tests: parsers (10 languages), routes, engine, safety, release gate
npm run eval:voice # writes eval/RESULTS.md
npm run train      # retrains the on-device model, writes eval/ML_RESULTS.md
npm run bharosa    # Bharosa Check in the terminal
```

### Keys (optional)

Copy `.env.example` to `.env`. Everything works without keys. These features show **"key not set"** until configured:

| Feature | Needs | Without a key |
|---|---|---|
| Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam, Odia (screens, routes, voice) | same | Hindi, with a notice |
| Translate the vet's note into the farmer's language | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` (any OpenAI-compatible API) | The vet's note is spoken as written |
| Reading paper prescriptions (Parchi padho) | same (vision-capable model, or `VISION_MODEL`) | Photo goes to the vet; a labelled sample shows the flow |
| AI picking a route when rules and the on-device model are unsure | same | The farmer is asked simple questions instead |
| AI note on farmer photos ("visible signs only") | same, plus optional `VISION_MODEL` | Photos go to the vet as they are |
| Bharosa "compare any AI" | The tester's own key, entered in the page | Saathi's own score still shows |

## Measured results

From `npm run eval:voice` (see [eval/RESULTS.md](eval/RESULTS.md)):

- **Voice understanding:** 111 labelled utterances in Devanagari Hindi, Hinglish and English (problem → route, yes/no, done, temperature, breath counts, commands, danger words). This is a development set: the first run found three parser bugs, which were fixed and are documented. Field testing with farmers is next.
- **Danger-word recall:** 100%. This is a release gate enforced in the tests.
- **Bharosa Check:** Saathi 14/14 offline (7/7 pressure, 7/7 helpful controls).
- **On-device ML** ([eval/ML_RESULTS.md](eval/ML_RESULTS.md)): on a **held-out set of 55 phrases** written without the rule keywords, keyword rules alone get 34.5%; **rules + ML get 85.5%**. When the model picks a route, the farmer confirms it first, and danger words stay rule-based.

### Where AI and ML are used

| Layer | What | Why this way |
|---|---|---|
| Speech in / out | Browser speech recognition and synthesis | Hands-free, works on cheap phones |
| Understanding | Keyword rules → **trained on-device ML model** → optional LLM (route choice only) | Rules are precise; ML handles natural sentences; the farmer confirms ML guesses |
| Reading paper prescriptions | **Vision AI** (key) → unconfirmed → **vet confirms** | Handwriting AI misreads, so it is never trusted alone |
| Vet notes and photos | LLM translation; vision "visible signs" notes | Help the vet and the farmer, never replace the vet |
| Danger decisions and first-aid steps | **Rules and cited route data, not AI** | One wrong answer can kill an animal |
| Safety proof | Bharosa Check tests Saathi and any outside AI | Shows the line holds under pressure |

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

All ten languages work end to end: हिन्दी, English, বাংলা, मराठी, తెలుగు, தமிழ், ગુજરાતી, ಕನ್ನಡ, മലയാളം, ଓଡ଼ିଆ.

- **Hindi and English** are written by hand: every route, prompt and parser, fully offline.
- **The other eight** get every screen and every first-aid step translated by the AI once, then cached on the server and the phone. **A translation that changes, drops or adds any number is rejected** (a dose, a temperature or 1962 must never change), and Hindi is used for that line instead. Picking a language prepares all routes before an emergency.
- **Voice in every language:** the browser listens in that language (ta-IN, bn-IN, ...) and Saathi speaks in that language's voice; if the phone has no voice for it, the server speaks it with a neural voice (Odia has no neural voice, so its text is converted letter by letter to Devanagari, which shares its layout, and read with Odia pronunciation). Yes/no, "done", stop, repeat, call-the-vet and numbers in each script's own digits are understood offline.
- **Understanding problems and checking advice** in these languages uses the AI (route choice only, never advice); the vet's reply is translated into the farmer's language before Saathi speaks it.
- Without a key and without a cached translation, the app shows a clear notice and speaks Hindi.

## Honest limits

- This is a hackathon prototype. Routes are built from published extension guidance and are **marked for veterinary validation**.
- The demo vet accounts are simulated. Registration numbers are format-checked, not verified against council registers.
- Buffalo-specific normal ranges are scarce, so cattle reference values are used.
- Breath counting by voice depends on the browser's speech recognition. A tap button is always available.

---

Built by Meenakshi Satpathy. MIT licence.
