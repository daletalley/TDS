/** The things people need now and then, behind “More”. */
import { hasOwnParts, hasSample } from '../demo.js';
import { currentTimeline, store } from './session.js';
import { lastChange, undo } from './changes.js';
import { shopForm } from './forms.js';
import { clearAll, exportParts, importDialog, resetSample, restoreDialog, saveBackup } from './files.js';
import { openMenu } from './menu.js';

const go = hash => () => { location.hash = hash; };
const FILES = 'Import, export and backup';

// A list is the parts as a spreadsheet. A backup is everything, to move to another device or keep safe.
const fileTools = () => [
  ['Load a list', importDialog, 'Add or update parts from a spreadsheet (CSV).'], store.data.items.length > 0 && ['Save the list', exportParts, 'Your parts as a spreadsheet (CSV).'],
  ['Save a backup', saveBackup, 'Everything: parts, shelves, orders and history.'], ['Load a backup', restoreDialog, 'Replace everything here with a saved backup.'],
  hasOwnParts(store.data) && !hasSample(store.data) && ['Clear everything', clearAll, 'Remove every part, order and shelf.'],
  !hasOwnParts(store.data) && (hasSample(store.data) ? ['Start the sample over', resetSample, 'Put the sample shop back as it was.'] : ['Put the sample parts back', resetSample, 'Look around the sample shop again.'])
];

export function tools() {
  const days = -currentTimeline().first;
  return [
    lastChange() && [`Undo: ${lastChange()}`, undo],
    ['Count the shelves', go('#/count')], ['History', go('#/history')], days > 1 && [`Usage, last ${days} days`, go('#/past')],
    ['Print shelf labels', go('#/labels')], ['Shop name and address', shopForm], [FILES, () => openMenu(FILES, fileTools())]
  ];
}
