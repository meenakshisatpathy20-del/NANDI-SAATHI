# Wispr Flow in Nandi Saathi

Nandi Saathi is voice at both ends:

- **Farmer:** speaks to Saathi in the phone app (browser speech recognition) and hears every answer.
- **Vet:** works on a laptop or phone all day and replies to cases by speaking with **Wispr Flow**, which types wherever the cursor is.

## Where vets use Wispr Flow

1. **Replying to a case** (`/vet` → open a case → "Reply by voice with Wispr Flow").
   - The vet clicks the reply box, holds the Wispr Flow key (`fn` on Mac, `Ctrl`+`Win` on Windows) and speaks the advice and treatment.
   - The text lands in the box, the vet presses **Send to farmer**, and Saathi speaks it on the farmer's phone (translated into the farmer's language when an AI key is set).
   - A reply of a few sentences takes seconds to dictate, which keeps the report → treatment gap small.
2. **Prescribing.** Medicine names and doses can be dictated into the e-prescription fields.
3. **Reviewing first-aid routes** (`/vet` → "Review first-aid routes"). Vets dictate "Approved" or a corrected instruction. Saved reviews appear on that step with the vet's name.
4. **Farmers on a computer** can also dictate into the text boxes on the home screen and in the advice checker.

## The "dictation detected" badge

The reply box notices when a burst of text arrives without typing or pasting, which is how dictation tools like Wispr Flow insert text. The reply is then marked **🎙️ Wispr Flow** on the farmer's case page.

This is a heuristic, not an integration with Wispr Flow's software: it shows that the reply was dictated, so judges and users can see voice working on the vet side.

## Without Wispr Flow

Typing works everywhere. Wispr Flow makes the vet faster, but nothing depends on it.
