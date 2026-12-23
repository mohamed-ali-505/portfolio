// Every setting of the sound is in this file. Change a number, save, and listen.
export const sound = {
  volume: 0.8, // everything together, 0 to 1
  speech: 'deep', // who speaks for Dot: a folder in src/assets/voice
  speechVolume: 0.95,
  voice: 'round' as 'round' | 'wood' | 'bubble', // the character of Dot's voice: one of the names below

  voices: {
    //         pitch in Hz, how much it wanders (half tones), length of a sound (s), volume, how it is made
    round: { pitch: 196, wander: 1.5, length: 0.15, level: 0.34, kind: 'hum' }, // a soft hum with an opening mouth
    wood: { pitch: 233, wander: 2, length: 0.13, level: 0.27, kind: 'bar' }, // a small wooden bar
    bubble: { pitch: 247, wander: 2.5, length: 0.11, level: 0.26, kind: 'drop' }, // a round drop that rises
  },
  // After these lines he laughs a little (names from content/dot.yaml, or project-<file> and stop-<number from 0>).
  laughs: ['intro-1', 'hero-1', 'reel-1', 'near-2', 'click-1', 'project-re-electro', 'project-clinic-platform', 'stop-0'],

  // The volume of each small touch. 0 turns it off. Mohamed chose silence on 23 December 2026: only Dot's voice is heard.
  touches: {
    key: 0, // a letter typed in the terminal (was 0.1)
    run: 0, // Run (was 0.3)
    patter: 0, // the dots gather into Dot (was 0.09)
    glasses: 0, // the sunglasses land, or go up (was 0.2)
    land: 0, // Dot arrives in a seat (was 0.2)
    hover: 0, // the pointer enters a button, a project or a card (was 0.035)
    press: 0, // a press on any of them (was 0.11)
    stop: 0, // the wheel reaches a stop (was 0.07)
    menu: 0, // the menu opens or closes (was 0.1)
  },
  // The recorded effects: files in src/assets/sound, made by studio/sound/make.py (see HOW_TO_EDIT.md).
  // name of the moment: [file, volume]. 0 turns it off. To change a sound, write the name of another file.
  effects: {
    film: ['film', 1.1], // the whole track of the showreel
    type: ['type-1', 0.5], typeB: ['type-2', 0.45], typeC: ['type-3', 0.4], click: ['click', 0.5],
    lens: ['lens', 0.5], catch: ['catch', 0.7], good: ['good', 0.4],
    message: ['message', 0.4], link: ['link', 0.4],
    bar: ['bar', 0.42], line: ['line', 0.35],
    apart: ['apart', 0.7], // the pieces of any project come apart
    'fall-support-agent': ['fall-support-agent', 0.5], 'fall-customer-retention': ['fall-customer-retention', 0.6], 'fall-no-show-prediction': ['fall-no-show-prediction', 0.5],
    'fall-sd-arch': ['fall-sd-arch', 0.7], 'fall-clinic-platform': ['fall-clinic-platform', 0.5], 'fall-re-electro': ['fall-re-electro', 0.45],
    'fall-sales-analysis': ['fall-sales-analysis', 0.6], 'fall-hr-analytics': ['fall-hr-analytics', 0.6], 'fall-layoffs-analysis': ['fall-layoffs-analysis', 0.55],
  } as Record<string, [file: string, volume: number]>,
  // The melody of the pieces that fall into place, in half tones. The last one is the piece that closes the picture.
  tunes: {
    'support-agent': [0, 5, 0, 5, 7, 12, 0], 'customer-retention': [7, 5, 4, 2, 0, -2, -5], 'no-show-prediction': [0, 0, 0, 0, 0, 7, -5], 'sd-arch': [0, 3, 0, 3, 0, 3, -4],
    'clinic-platform': [-5, 0, 4, 7, 4, 7, 0], 're-electro': [0, 2, 4, 2, 0, 2, -5], 'sales-analysis': [-5, -3, 0, 2, 4, 7, 0], 'hr-analytics': [0, 2, 0, 2, 5, 2, -3], 'layoffs-analysis': [5, 4, 2, 0, -1, -3, -7],
  } as Record<string, number[]>,
  whileHeSpeaks: 0.3, // the effects and the film go down to this part of their volume

  hoverPause: 0.14, // seconds: a fast pointer makes no more than one tick in this time
};
