import { h, button, openDialog, dialogHeader, download, icon } from './ui.js';

/** Backup dialog shared by apps that keep personal data. `read` checks a file and returns { summary, apply }. */
export function backupDialog({ name, data, read }) {
  let pending = null;
  let problem = '';
  openDialog({
    label: 'Backup and restore',
    build: ({ close, refresh }) => [
      dialogHeader('Backup and restore', `${name} saves in this browser only. Keep a copy of anything you’d miss.`, close),
      h('div', { class: 'dialog-body' },
        h('div', {}, button('Download a backup', () => download(`${name.toLowerCase()}-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json'), { icon: 'download', key: 'backup-download' })),
        h('label', { class: 'field' }, h('span', {}, 'Restore from a backup'), h('input', { type: 'file', key: 'backup-file', accept: '.json,application/json', onchange: async event => {
          pending = null; problem = '';
          try { pending = read(JSON.parse(await event.target.files[0].text())); } catch { problem = `That isn’t a ${name} backup.`; }
          refresh();
        } })),
        problem && h('p', { class: 'notice', role: 'alert' }, icon('alert'), problem),
        pending && h('p', { role: 'status' }, pending.summary)),
      h('footer', { class: 'dialog-foot' }, button('Close', close), button('Restore', async () => { if (await pending.apply()) close(); }, { kind: 'primary', key: 'restore', disabled: !pending }))
    ]
  });
}
