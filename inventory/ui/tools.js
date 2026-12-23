/** The things people need now and then, behind “More”. */
import { hasOwnParts, hasSample } from '../demo.js';
import { currentTimeline, store } from './session.js';
import { lastChange, undo } from './changes.js';
import { shopForm } from './forms.js';
import { clearAll, exportParts, importDialog, resetSample, restoreDialog, saveBackup } from './files.js';
import { openMenu } from './menu.js';

const go = hash => () => { location.hash = hash; };
const FILES = 'Save or load a list';

const fileTools = () => [
  ['Load a list', importDialog], store.data.items.length > 0 && ['Save the list', exportParts], ['Save a backup', saveBackup], ['Load a backup', restoreDialog],
  hasOwnParts(store.data) && !hasSample(store.data) && ['Clear everything', clearAll], !hasOwnParts(store.data) && [hasSample(store.data) ? 'Start the sample over' : 'Put the sample parts back', resetSample]
];

export function tools() {
  const days = -currentTimeline().first;
  return [
    lastChange() && [`Undo: ${lastChange()}`, undo],
    ['Count the shelves', go('#/count')], ['Every change, newest first', go('#/history')], days > 1 && [`What you used, last ${days} days`, go('#/past')],
    ['Print shelf labels', go('#/labels')], ['Shop details', shopForm], [FILES, () => openMenu(FILES, fileTools())]
  ];
}
