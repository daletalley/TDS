import { h, button, openDialog, dialogHeader, download, icon } from './ui.js';

/** Backup dialog shared by apps that keep personal data. `read` checks a file and returns { summary, apply }. */
export function backupDialog({ name, data, read }) {
  let pending = null;
  let problem = '';
  let chosen = '';
  openDialog({
    label: 'Backup and restore',
    build: ({ close, refresh }) => {
      // The browser's own file field says "Choose File" and "No file chosen" in its own look, so it stays out of sight behind a button in the app's.
      const picker = h('input', { type: 'file', key: 'backup-file', keep: 'backup-file', hidden: true, accept: '.json,application/json', 'aria-label': 'Restore from a backup', onchange: async event => {
        pending = null; problem = '';
        const [file] = event.target.files;
        chosen = file?.name ?? '';
        if (file) try { pending = read(JSON.parse(await file.text())); } catch { problem = `That file isn’t a ${name} backup. Choose the one you downloaded here. Its name starts with “${name.toLowerCase().replaceAll(' ', '-')}-backup”.`; }
        refresh();
      } });
      return [
        dialogHeader('Backup and restore', `${name} saves on this device only. Keep a copy of anything you’d miss.`, close),
        h('div', { class: 'dialog-body' },
          h('div', {}, button('Download a backup', () => download(`${name.toLowerCase().replaceAll(' ', '-')}-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json', 'Backup saved.'), { icon: 'download', key: 'backup-download' })),
          h('label', { class: 'field' }, h('span', { id: 'backup-restore-label' }, 'Restore from a backup'),
            picker,
            // Shows the chosen file's name, cut short with an ellipsis rather than wrapping a long one onto several lines.
            h('div', { style: { 'min-width': '0' } }, h('button', { type: 'button', class: 'button', key: 'backup-choose', 'aria-describedby': 'backup-restore-label', style: { 'max-width': '100%' }, onclick: event => event.currentTarget.closest('.field').querySelector('input[type=file]').click() },
              icon('upload'), h('span', { style: { overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap', 'min-width': '0' } }, chosen || 'Choose a backup file…')))),
          problem && h('p', { class: 'notice', role: 'alert' }, icon('alert'), problem),
          pending && h('p', { role: 'status' }, pending.summary)),
        // The X in the corner closes it, so the foot holds only what this window is for.
        h('footer', { class: 'dialog-foot' }, button('Restore', async () => { if (await pending.apply()) close(); }, { kind: 'primary', key: 'restore', disabled: !pending }))
      ];
    }
  });
}
