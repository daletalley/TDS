import { h, button, openDialog, dialogHeader, download, icon } from './ui.js';

/** Backup dialog shared by apps that keep personal data. `read` checks a file and returns { summary, apply }. */
export function backupDialog({ name, data, read }) {
  let pending = null;
  let problem = '';
  openDialog({
    label: 'Backup and restore',
    build: ({ close, refresh }) => [
      dialogHeader('Backup and restore', `${name} saves on this device only. Keep a copy of anything you’d miss.`, close),
      h('div', { class: 'dialog-body' },
        h('div', {}, button('Download a backup', () => download(`${name.toLowerCase().replaceAll(' ', '-')}-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json', 'Backup saved.'), { icon: 'download', key: 'backup-download' })),
        h('label', { class: 'field' }, h('span', {}, 'Restore from a backup'), h('input', { type: 'file', key: 'backup-file', keep: 'backup-file', accept: '.json,application/json', onchange: async event => {
          pending = null; problem = '';
          const [file] = event.target.files;
          if (file) try { pending = read(JSON.parse(await file.text())); } catch { problem = `That file isn’t a ${name} backup. Choose the one you downloaded here. Its name starts with “${name.toLowerCase().replaceAll(' ', '-')}-backup”.`; }
          refresh();
        } })),
        problem && h('p', { class: 'notice', role: 'alert' }, icon('alert'), problem),
        pending && h('p', { role: 'status' }, pending.summary)),
      h('footer', { class: 'dialog-foot' }, button('Close', close), button('Restore', async () => { if (await pending.apply()) close(); }, { kind: 'primary', key: 'restore', disabled: !pending }))
    ]
  });
}
