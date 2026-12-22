import { RESET_MID } from './rules.js';

const LIMITED_TOP = { base: 0.004, offRate: 0.004, soft: 66, rateUp: '50:50', guarantee: false };

const PITY = {
    limitedCharacter: {
        top: {
            ...LIMITED_TOP,
            hard: 100,
            featuredHard: 100,
            step: 0.004,
            late: { from: 90, step: 0.02 },
            estimated: true,
        },
        mid: RESET_MID,
    },
    limitedMotive: { top: { ...LIMITED_TOP, hard: 80, featuredHard: 80, step: 0.01 }, mid: RESET_MID },
    standard: { top: { base: 0.008, hard: 80, soft: 66, step: 0.025 }, mid: RESET_MID },
    debut: { top: { base: 0.008, hard: 50 }, mid: RESET_MID },
};

export default {
    currency: {
        name: 'Reactor Crystal',
        perPull: 160,
        ticket: 'Simulation Shot',
        paid: { name: "Philosopher's Stone", rate: 1 },
    },
    copySymbols: { character: 'P', weapon: 'A' },
    pullNoun: 'revelations',
    source: 'clipboard',
    historyName: 'Revelation Records',
    uigfKey: 'sp',
    itemKinds: { Character: 'character', Motive: 'weapon' },
    ranks: [
        { id: 'top', rankType: '5', label: '5★', plural: 'five-stars' },
        { id: 'mid', rankType: '4', label: '4★' },
    ],
    standardPool: [
        'Cynthia II',
        'Gratia',
        'Rex',
        'Tinsley',
        'Morgane',
        'The Daydream Mystery',
        'The Chivalry Mystery',
        'The Ordinance Mystery',
        'The Unrecognised Gear Mystery',
        'The Love and Death Mystery',
    ],
    banners: [
        {
            id: 'limitedCharacter',
            label: 'Limited-Time Repertoire',
            gachaType: '2001',
            group: 'character',
            main: true,
            limited: true,
            ticket: 'Judgement Shot',
            pity: PITY.limitedCharacter,
        },
        {
            id: 'limitedMotive',
            label: 'Limited-Time Monologue',
            gachaType: '3001',
            group: 'weapon',
            main: true,
            limited: true,
            ticket: 'Deduction Shot',
            pity: PITY.limitedMotive,
        },
        {
            id: 'standardCharacter',
            label: 'Standard Repertoire',
            gachaType: '1001',
            group: 'character',
            pity: PITY.standard,
        },
        {
            id: 'standardMotive',
            label: 'Standard Monologue',
            gachaType: '1002',
            group: 'weapon',
            pity: PITY.standard,
        },
        {
            id: 'debut',
            label: 'Debut Performance',
            gachaType: '4001',
            group: 'character',
            oneTime: true,
            multiOnly: true,
            pity: PITY.debut,
        },
    ],
};
