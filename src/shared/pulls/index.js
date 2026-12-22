import genshin from './adapters/genshin.js';
import starRail from './adapters/starRail.js';
import zenless from './adapters/zenless.js';
import neverness from './adapters/neverness.js';
import silverPalace from './adapters/silverPalace.js';

export const PULL_ADAPTERS = {
    'Genshin Impact': genshin,
    'Honkai: Star Rail': starRail,
    'Zenless Zone Zero': zenless,
    'Neverness To Everness': neverness,
    'Silver Palace': silverPalace,
};

export const PULL_GAMES = Object.keys(PULL_ADAPTERS);
