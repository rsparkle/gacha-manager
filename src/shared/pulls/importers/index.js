import paimonMoe from './paimonMoe.js';
import nteHistoryExporter from './nteHistoryExporter.js';
import starRailStation from './starRailStation.js';
import rngMoe from './rngMoe.js';

export const FILE_IMPORTERS = [paimonMoe, nteHistoryExporter, starRailStation, rngMoe];

export const importersFor = (adapter) => FILE_IMPORTERS.filter((importer) => importer.games.includes(adapter?.uigfKey));
