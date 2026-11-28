import type { T } from './i18n/lang';
import type { Hotspot, Tool } from './routes/types';

/**
 * A vet's e-prescription and what Saathi does with it: read it aloud, track
 * doses, count down the milk-withholding period and, only when the vet allows
 * the farmer to give it, walk through the steps in the 3D cowshed.
 * Saathi never changes, adds to or interprets the treatment.
 */

export type Form = 'injection' | 'oral' | 'bolus' | 'topical' | 'pour-on' | 'other';
export type Way = 'IM' | 'SC' | 'IV' | 'oral' | 'skin';

export interface RxItem {
  medicine: string;
  form: Form;
  way: Way;
  dose: string; // exactly as the vet wrote it, e.g. "15 ml"
  timesPerDay: number;
  days: number;
  /** The vet allows the farmer to give this one at home. */
  farmerMayGive: boolean;
  note?: string;
}

export interface Prescription {
  id: string;
  caseId: string;
  vetName: string;
  vetReg: string;
  council: string;
  createdAt: string;
  items: RxItem[];
  /** Free text advice the vet wrote or dictated (Wispr Flow). */
  advice: string;
  milkWithdrawalDays: number;
  meatWithdrawalDays?: number;
  /** false = read from a paper prescription by AI and not yet confirmed by a vet. */
  verified?: boolean;
  source?: 'vet-app' | 'paper-ai' | 'paper-sample';
  /** Lines the AI could not read clearly. */
  unreadable?: string[];
}

export const isVerified = (rx: Prescription) => rx.verified !== false;

export interface DoseLog {
  rxId: string;
  item: number;
  at: string;
}

const FORM_HI: Record<Form, string> = { injection: 'इंजेक्शन', oral: 'मुँह से', bolus: 'गोली (बोलस)', topical: 'लगाने वाली दवा', 'pour-on': 'पीठ पर डालने वाली दवा', other: 'दवा' };
const WAY_HI: Record<Way, string> = { IM: 'मांसपेशी में', SC: 'चमड़ी के नीचे', IV: 'नस में (सिर्फ़ डॉक्टर)', oral: 'मुँह से', skin: 'चमड़ी पर' };
const WAY_EN: Record<Way, string> = { IM: 'into the muscle', SC: 'under the skin', IV: 'into the vein (vet only)', oral: 'by mouth', skin: 'on the skin' };

export function totalDoses(it: RxItem): number {
  return Math.max(1, it.timesPerDay) * Math.max(1, it.days);
}

/** What Saathi says when the farmer taps "Suno" on a prescription. */
export function rxSpeech(rx: Prescription): T {
  const unverified = !isVerified(rx);
  const hi: string[] = unverified
    ? ['ध्यान दीजिए: यह कागज़ की पर्ची AI ने पढ़ी है। डॉक्टर ने अभी पक्की नहीं की। दवा देने से पहले डॉक्टर से पक्का कीजिए।']
    : [`डॉक्टर ${rx.vetName} की पर्ची।`];
  const en: string[] = unverified
    ? ['Note: this paper prescription was read by AI and is not yet confirmed by a vet. Confirm with the vet before giving any medicine.']
    : [`Prescription from Dr. ${rx.vetName}.`];
  rx.items.forEach((it, i) => {
    const who = unverified ? { hi: '', en: '' } : it.farmerMayGive ? { hi: ' यह आप घर पर दे सकते हैं, डॉक्टर ने अनुमति दी है।', en: ' The vet allows you to give this at home.' } : { hi: ' यह डॉक्टर या पैरावेट देंगे।', en: ' The vet or paravet will give this.' };
    hi.push(`${i + 1}. ${it.medicine}, ${FORM_HI[it.form]}, ${it.dose}, ${WAY_HI[it.way]}, दिन में ${it.timesPerDay} बार, ${it.days} दिन।${who.hi}`);
    en.push(`${i + 1}. ${it.medicine}, ${it.form}, ${it.dose}, ${WAY_EN[it.way]}, ${it.timesPerDay} time(s) a day for ${it.days} day(s).${who.en}`);
  });
  if (rx.milkWithdrawalDays > 0) {
    hi.push(`दवा के बाद ${rx.milkWithdrawalDays} दिन तक इस पशु का दूध न बेचें, न घर में इस्तेमाल करें।`);
    en.push(`Do not sell or use this animal's milk for ${rx.milkWithdrawalDays} days after the medicine.`);
  }
  if (rx.advice.trim()) {
    hi.push(`डॉक्टर की सलाह: ${rx.advice}`);
    en.push(`Vet's advice: ${rx.advice}`);
  }
  hi.push('पूरा कोर्स ज़रूरी है, बीच में मत छोड़िए।');
  en.push('Complete the full course, do not stop early.');
  return { hi: hi.join(' '), en: en.join(' ') };
}

/** Milk is safe again after the last dose + withdrawal days. */
export function milkSafeFrom(rx: Prescription): Date {
  const lastDay = Math.max(1, ...rx.items.map((i) => i.days));
  const d = new Date(rx.createdAt);
  d.setDate(d.getDate() + lastDay - 1 + rx.milkWithdrawalDays);
  d.setHours(23, 59, 0, 0);
  return d;
}

export function milkDaysLeft(rx: Prescription, now = new Date()): number {
  if (rx.milkWithdrawalDays <= 0) return 0;
  const ms = milkSafeFrom(rx).getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 86_400_000);
}

export function dosesGiven(rx: Prescription, item: number, logs: DoseLog[]): number {
  return logs.filter((l) => l.rxId === rx.id && l.item === item).length;
}

export function courseDone(rx: Prescription, logs: DoseLog[]): boolean {
  return rx.items.every((it, i) => !it.farmerMayGive || dosesGiven(rx, i, logs) >= totalDoses(it));
}

/** A step in the 3D dose guide. Only built from the vet's prescription. */
export interface GuideStep {
  say: T;
  focus?: Hotspot;
  tool?: Tool;
}

export function doseGuide(rx: Prescription, item: number): GuideStep[] | null {
  const it = rx.items[item];
  // Never for an AI-read paper prescription until a vet confirms it.
  if (!it || !isVerified(rx) || !it.farmerMayGive || it.way === 'IV') return null;
  const by: T = { hi: `डॉक्टर ${rx.vetName} ने लिखा है`, en: `Dr. ${rx.vetName} has prescribed` };
  const steps: GuideStep[] = [
    { say: { hi: `${by.hi}: ${it.medicine}, ${it.dose}। पहले दवा का नाम पैकेट पर मिलाइए। अलग हो तो मत दीजिए।`, en: `${by.en}: ${it.medicine}, ${it.dose}. First match the name on the pack. If it is different, do not give it.` }, tool: 'bag' },
    { say: { hi: 'पशु को रस्सी से अच्छे से बाँधिए, किसी को सिर पकड़ने को कहिए।', en: 'Tie the animal firmly and ask someone to hold the head.' }, focus: 'neck', tool: 'rope' },
    { say: { hi: 'हाथ साबुन से धोइए।', en: 'Wash your hands with soap.' }, tool: 'bucket' },
  ];
  if (it.form === 'injection' && (it.way === 'IM' || it.way === 'SC')) {
    steps.push(
      { say: { hi: `नई, साफ़ सुई लीजिए और ठीक ${it.dose} भरिए। न कम, न ज़्यादा।`, en: `Take a new, clean needle and draw exactly ${it.dose}. Not less, not more.` }, tool: 'syringe' },
      it.way === 'IM'
        ? { say: { hi: 'जगह: गर्दन की मांसपेशी, कंधे से एक हाथ आगे, जहाँ चमक रहा है। पुट्ठे में नहीं, उससे मांस खराब होता है।', en: 'Site: the neck muscle, a hand’s width in front of the shoulder, where it glows. Not the rump, that damages meat.' }, focus: 'neck', tool: 'syringe' }
        : { say: { hi: 'जगह: गर्दन की ढीली चमड़ी। चमड़ी को चुटकी में उठाकर तंबू बनाइए, उसके नीचे।', en: 'Site: the loose skin of the neck. Pinch it up into a tent and give it underneath.' }, focus: 'neck', tool: 'syringe' },
      { say: { hi: 'जैसा डॉक्टर ने दिखाया था वैसे ही दीजिए। शक हो तो रुकिए और डॉक्टर को कॉल कीजिए।', en: 'Give it exactly as the vet showed you. If unsure, stop and call the vet.' }, focus: 'neck', tool: 'syringe' },
      { say: { hi: 'इस्तेमाल की हुई सुई दोबारा मत लगाइए। उसे बोतल में बंद करके रखिए।', en: 'Never reuse the needle. Keep it closed in a bottle for disposal.' }, tool: 'syringe' },
    );
  } else if (it.way === 'oral') {
    steps.push({ say: { hi: 'पशु का सिर सीधा रखिए, बहुत ऊपर नहीं। धीरे-धीरे दीजिए, ताकि वह निगल सके।', en: 'Keep the head level, not raised high. Give it slowly so it can swallow.' }, focus: 'mouth' });
  } else if (it.way === 'skin') {
    steps.push({ say: { hi: 'जगह साफ़ कीजिए और दवा सिर्फ़ उसी जगह लगाइए जहाँ डॉक्टर ने कहा।', en: 'Clean the area and apply only where the vet said.' }, focus: 'wound', tool: 'cloth' });
  }
  steps.push({ say: { hi: 'आधा घंटा पशु पर नज़र रखिए। काँपना, साँस तेज़ या सूजन हो तो तुरंत डॉक्टर को बताइए।', en: 'Watch the animal for half an hour. If it trembles, breathes fast or swells, tell the vet right away.' }, focus: 'nose' });
  return steps;
}

/** Title for a case card: a first-aid route or a paper prescription. */
export const PARCHI_TITLE: T = { hi: 'कागज़ की पर्ची', en: 'Paper prescription' };
