import type { RxItem } from './rx';

/**
 * The sample paper prescription (public/sample-parchi.png) and what it says.
 * Used ONLY when no AI key is set, so the demo works offline; it is always
 * labelled "sample, pre-read" in the app and never presented as AI output.
 */
export const SAMPLE_PARCHI = {
  vetName: 'R. K. Verma',
  vetReg: 'UPSVC-3307',
  items: [
    { medicine: 'Inj. Meloxicam', form: 'injection', way: 'IM', dose: '15 ml', timesPerDay: 1, days: 3, farmerMayGive: false },
    { medicine: 'Liv-52 Vet bolus', form: 'bolus', way: 'oral', dose: '2 bolus', timesPerDay: 2, days: 5, farmerMayGive: false },
  ] as RxItem[],
  milkWithdrawalDays: 4,
  advice: 'Keep in shade, plenty of water. Review after 3 days.',
  unreadable: [] as string[],
};
