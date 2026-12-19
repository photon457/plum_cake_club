// All tunable numbers live here. Distances are metres, times are seconds.
export const CONFIG = {
  player: { radius: 0.3, walkSpeed: 2.6, sneakSpeed: 1.3, walkNoise: 0.15 },
  noise: {
    range: 12,          // how far a full-volume noise carries
    wallFactor: 0.5,    // loudness multiplier for each wall in the way
    floor: 0.05,        // anything quieter than this is not heard
    wakeGain: 1.4,      // wake meter per second for full noise at zero distance
    drain: 0.08,        // wake meter lost per quiet second
    stirAt: 0.35,
    floorFactor: 0.4,   // loudness multiplier for sound through a floor or ceiling
  },
  adult: {
    radius: 0.3, searchSpeed: 1.4, chaseSpeed: 2.2,
    sightRange: 5, sightHalfAngle: (50 * Math.PI) / 180,
    catchDistance: 0.75, lookTime: 4, loseSightTime: 1.5,
  },
  appachan: { hearing: 0.7 },
  ammachi: { hearing: 1 },
  kuttan: { hearing: 1.4, barkSeconds: 3, chewSeconds: 45 },
  uncle: { hearing: 0.75, bumpReach: 0.9 },
  aunty: { hearing: 0.7 },
  events: { first: 45, minGap: 30, maxGap: 55, catGap: 35 },
  cover: { fan: 0.9, powerCut: 1.15, loud: 0.5, rain: 0.55 }, // multiplier on how well you are heard
  chappal: { distance: 5, loudness: 0.85 },
  kunjumon: { notice: 3.5, patience: 6, speed: 1.6, yell: 0.95 },
  objects: { count: 6, creakyDoors: 3, reach: 0.55 },
  candle: { range: 9, intensity: 1.7 },
  round: { seconds: 600 }, // midnight to the 5 am rooster
  interact: { reach: 1.3, tins: 5 },
  cake: { carryNoiseBoost: 1.8, smellRange: 6 },
  excuse: { seconds: 90 }, // playing together, a cousin who never answers is sent to bed
  net: { sendEvery: 0.1, maxStep: 4, silence: 1.5 }, // seconds between updates; furthest believable move; when a guest counts as idle
  cousinColors: ['#c9303a', '#2a5aa8', '#e8b04b', '#6a4a8a'], // the others' shirts and map dots, by place in the room
  light: { delay: 0.7, litSight: 8, darkSight: 2.4 }, // seconds to reach a switch; how far an adult sees you in a lit room, and in the dark with your lamp off
  breath: { range: 2.2, seconds: 5, maxNoise: 0.08, snoreMin: 0.14, snoreMax: 0.3, snoreSeconds: 1.6 },
  clank: { fuse: 0.3, snack: 0.4, openTin: 0.35, takeKey: 0.12, unlock: 0.25, seconds: 0.6 },
  mic: {
    calibrationSeconds: 3,
    marginDb: 10,       // this far above room silence counts as nothing (lets whispers through)
    spanDb: 30,         // margin + span = full volume
    pauseSeconds: 1.2,  // this much quiet after speaking ends the player's turn
  },
};
