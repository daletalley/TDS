import { h, button, dialogHeader, openDialog, render } from '../../app-kit/ui.js';
import { draftOf } from '../drafts.js';
import { isRecipe, readRecipe } from '../importer.js';
import { ACCEPT, isPicture, readFiles } from '../files.js';
import { fromMeal, linkIn, mealPhoto, readLink, searchMeals } from '../online.js';
import { play } from '../motion.js';
import { openEditor } from './editor.js';
import { actionButton, goTo, linkButton, picture } from './parts.js';
import { findInLibrary, loadLibrary } from '../library.js';
import { totalTime } from '../domain.js';

const SHOWN = 8;
/** "Failed to fetch" and its cousins in other browsers: the request didn't get out, which is about the connection, not the site. */
const unreached = error => error instanceof TypeError && /fetch|network|load failed/i.test(error.message);
const hostOf = address => { try { return new URL(address).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** What went wrong with a link, in plain words, by the reason the reader gave. */
const LINK_SORRY = {
  gone: ['That page isn’t there anymore', 'The link may be old, or part of it may be missing. If you have a picture or a copy of the recipe, add that instead.'],
  locked: ['That recipe is for members only', 'The site wants you to sign in or subscribe. If you can see it on your phone, take a screenshot of the recipe and add the screenshot here.'],
  social: ['Facebook and Instagram keep posts private', 'We can’t open the post from here. Take a screenshot of the recipe in the post, then add the screenshot here.'],
  blocked: ['We couldn’t get the recipe from that site', 'Some sites don’t allow it. Open the page, take a screenshot of the recipe, and add it here. We’ll read it for you.']
};

/**
 * The one way in: a dish to look up, a link, a pasted email, text or post, photos, screenshots or a file. The box works
 * out which it was given, and every route ends at the same form, filled in and ready to check. When something can't be
 * read, the window says so plainly and offers the easiest next step as a button.
 */
export function openAdd({ query = '', files: given = [] } = {}) {
  let working = new AbortController();
  const { element } = openDialog({ label: 'Add a recipe', className: 'add', backCloses: true, build: ({ close }) => {
    const out = h('div', { class: 'add-out' });
    const status = h('p', { class: 'add-status', role: 'status' });
    const go = button('Find recipe', () => start(), { kind: 'primary', key: 'paste-read' });
    const box = h('textarea', { id: 'paste', key: 'paste', rows: 1, enterkeyhint: 'search', autofocus: true, value: query, placeholder: 'Banana bread', 'aria-describedby': 'add-hint' });
    // No narrowing by type on a phone: the picker then offers photos, screenshots and files alike.
    const camera = h('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true, id: 'photo', onchange: event => { photos([...event.target.files]); event.target.value = ''; } });

    const say = (text, busy = false) => {
      element?.toggleAttribute('data-busy', busy);
      const words = status.querySelector('.say');
      if (busy && words && status.querySelector('.working')) { words.textContent = text; return; } // The ring keeps turning while the percentage climbs.
      render(status, busy && h('span', { class: 'working', 'aria-hidden': 'true' }), text && h('span', { class: 'say' }, text));
      play(status, [{ opacity: 0 }, {}], { duration: 260 });
    };
    const bringIn = nodes => [...nodes].slice(0, SHOWN).forEach((node, index) => play(node, [{ opacity: 0, transform: 'translateY(14px)' }, {}], { delay: index * 32 }));
    // This window is gone before the next one opens, and focus goes back to Add recipe once that closes.
    // The next one opens once this one has let go of its place in history, so the two never both step Back.
    const swap = next => {
      element.addEventListener('close', () => { document.querySelector('[data-key=new]')?.focus({ preventScroll: true }); next(); }, { once: true });
      close();
      element.remove();
    };
    // Something pasted or photographed is the cook's own work, so it is kept as a draft. A search result can simply be found again.
    const review = (recipe, { from = '', own = false, back, picture: copy } = {}) => swap(() => openEditor(null, { recipe, from, own, back }, { picture: copy }));
    const typeIt = copy => swap(() => openEditor(null, null, { picture: copy }));
    const label = () => { const text = box.value.trim(); go.querySelector('span').textContent = linkIn(text) ? 'Get recipe' : isRecipe(text) ? 'Read this recipe' : 'Find recipe'; };
    /** A kind message, and the next step as a button, shown where it can be seen and read out. */
    const help = (title, words, ...buttons) => {
      const heading = h('h3', { tabindex: -1 }, title);
      return h('div', { class: 'add-help' }, heading, h('p', {}, words), buttons.some(Boolean) && h('div', { class: 'add-next' }, ...buttons));
    };
    const show = (...nodes) => {
      render(out, ...nodes);
      bringIn(out.children);
      out.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      out.querySelector('h3')?.focus({ preventScroll: true });
    };
    const online = () => navigator.onLine;

    /** Each try replaces the last, and closing the window stops it. */
    async function attempt(message, run, sorry) {
      working.abort();
      const mine = working = new AbortController();
      render(out);
      say(message, true);
      try { await run(mine.signal); } catch (error) {
        if (mine.signal.aborted) return;
        console.warn('Add a recipe:', error.message);
        say('');
        show(...[sorry(error)].flat());
      }
    }
    function start() {
      const text = box.value.trim();
      if (!text) { box.focus(); return; }
      const link = linkIn(text);
      if (link) openLink(link); else if (isRecipe(text)) pasted(text); else lookUp(text);
    }
    /** Pasted words: a recipe goes straight to the form. Words with no recipe in them get help, not an empty form. */
    function pasted(text) {
      const recipe = readRecipe(text);
      if (recipe.found.ingredients || recipe.found.steps > 1) { review(recipe, { own: true }); return; }
      working.abort();
      say('');
      const attached = /\[[^\]\n]+\.(?:jpe?g|png|heic|gif|pdf|docx?)\]|\battach(?:ed|ment)\b|\bin the (?:picture|photo)\b|\bpic(?:ture)? of\b/i.test(text);
      show(help('We couldn’t find a recipe in that',
        attached ? 'It looks like the recipe came as a picture or an attachment. Save it to your phone, then add it here.' : 'Try copying just the recipe part and pasting it again, or type it in yourself.',
        attached && actionButton('camera', 'Add the picture', () => camera.click(), { key: 'pasted-photo', class: 'button primary' }),
        actionButton('pencil', 'Use what I pasted anyway', () => review(recipe, { own: true }), { key: 'use-anyway' })));
    }
    const openLink = link => attempt('Getting the recipe. This can take a few seconds.', async signal => {
      const recipe = await readLink(link, signal);
      signal.throwIfAborted();
      review(recipe, { from: hostOf(recipe.source ?? link) || hostOf(link) });
    }, error => {
      if (!online()) return help('You’re offline', 'Getting a recipe from a link needs the internet. Connect, then try again.', button('Try again', () => openLink(link), { kind: 'primary', key: 'try-again' }));
      // The request never got anywhere, so the site isn't to blame.
      if (unreached(error)) return help('We couldn’t reach the internet', 'Check your connection and try again.', button('Try again', () => openLink(link), { kind: 'primary', key: 'try-again' }));
      const [title, words] = LINK_SORRY[error.reason] ?? LINK_SORRY.blocked;
      return help(title, words,
        actionButton('camera', 'Add a screenshot', () => camera.click(), { key: 'link-screenshot', class: 'button primary' }),
        error.guess && actionButton('plus', `Search for “${error.guess}”`, () => { box.value = error.guess; label(); start(); }, { key: 'link-search' }),
        error.reason !== 'gone' && h('a', { class: 'button', href: link, target: '_blank', rel: 'noopener noreferrer', key: 'open-link' }, 'Open the page'));
    });
    /** The library answers at once and needs no service. TheMealDB's results are added after, if it answers. */
    const lookUp = words => attempt('Searching…', async signal => {
      const opened = await loadLibrary().then(() => true, () => false);
      signal.throwIfAborted();
      const ours = findInLibrary(words);
      const list = h('ul', { class: 'found-list' });
      const meals = [];
      const rows = () => [
        ...ours.map(recipe => ({ key: `library-${recipe.id}`, art: picture(recipe, 'dish'), title: recipe.title, detail: [recipe.category, totalTime(recipe), 'From the recipe library'].filter(Boolean).join(', '), run: () => swap(() => goTo(`#recipe/${recipe.id}`)) })),
        ...meals.map(meal => ({ key: `meal-${meal.idMeal}`, art: h('img', { src: mealPhoto(meal), alt: '', width: 64, height: 64, loading: 'lazy' }), title: meal.strMeal, detail: [meal.strArea, meal.strCategory === 'Miscellaneous' ? '' : meal.strCategory, 'TheMealDB'].filter(Boolean).join(', '), run: () => review(fromMeal(meal), { from: 'TheMealDB', back: () => openAdd({ query: words }) }) }))];
      let count = SHOWN;
      const draw = () => render(list, rows().slice(0, count).map(row => h('li', {}, h('button', { type: 'button', key: row.key, onclick: row.run }, row.art, h('span', {}, h('strong', {}, row.title), h('span', {}, row.detail)), h('span', { class: 'found-open', 'aria-hidden': 'true' }, 'Open')))));
      const more = () => { const total = rows().length; return total > count && linkButton(`Show all ${total}`, event => { const before = count; count = total; draw(); bringIn([...list.children].slice(before)); event.target.closest('button').remove(); list.children[before]?.querySelector('button').focus(); }, 'more-meals'); };
      const credits = () => h('p', { class: 'credit' }, ours.length > 0 && ['Library recipes from the ', h('a', { href: 'https://en.wikibooks.org/wiki/Cookbook:Table_of_Contents', target: '_blank', rel: 'noopener noreferrer' }, 'Wikibooks Cookbook'), meals.length ? '. ' : '.'], meals.length > 0 && ['Recipes and photos from ', h('a', { href: 'https://www.themealdb.com/', target: '_blank', rel: 'noopener noreferrer' }, 'TheMealDB'), '.']);
      const drawAll = () => { draw(); render(out, list, more(), credits()); };
      if (ours.length) {
        say(ours.near ? `Nothing in the library is called “${words}”. These are the closest.` : 'Pick one to open it.');
        drawAll();
        bringIn(list.children);
        status.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      }
      const answer = await searchMeals(words, signal).catch(error => { if (signal.aborted) throw error; return null; });
      signal.throwIfAborted();
      const found = answer?.meals ?? [];
      // Without the internet, neither the library nor the online search could be asked, so "nothing matches" would be untrue.
      if (!ours.length && !found.length && !answer && (!opened || !online())) {
        say('');
        show(help('You’re offline', 'Looking up recipes needs the internet. You can still paste a recipe you have, add a photo of one, or type it in.', button('Try again', () => lookUp(words), { kind: 'primary', key: 'try-again' })));
        return;
      }
      if (!ours.length && !found.length) { say(answer ? `No recipes found for “${words}”. Try one word, like “chicken”, or paste a link to a recipe you like.` : `Nothing in the recipe library matches “${words}”, and the online search isn’t answering. Try one word, or paste a recipe.`); status.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); return; }
      if (!found.length) return;
      const before = list.children.length;
      meals.push(...found);
      if (!ours.length) say(answer.close ? `Nothing called exactly “${words}”. These are close.` : 'Pick one to see it and save it.');
      drawAll();
      bringIn([...list.children].slice(before));
      if (!ours.length) status.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    }, error => unreached(error) ? help('We couldn’t reach the internet', 'Check your connection and try again. You can still paste a recipe, add a photo of one, or type it in.', button('Try again', () => lookUp(words), { kind: 'primary', key: 'try-again' })) : help(online() ? 'The recipe search isn’t answering' : 'You’re offline', 'You can still paste a recipe, add a photo of one, or type it in.', button('Try again', () => lookUp(words), { kind: 'primary', key: 'try-again' })));

    /** Photos, screenshots (several at once, in any order) or a file: an email, a PDF, a Word document, a saved page or an export. */
    function photos(files) {
      if (!files.length) return;
      const pictures = files.every(isPicture);
      const what = pictures ? (files.length > 1 ? 'pictures' : 'picture') : 'file';
      // A picture stays on screen beside the form, to copy from, when its words can't be read.
      const copy = pictures ? URL.createObjectURL(files[0]) : '';
      attempt(pictures ? `Reading your ${what}. The first one takes longest.` : 'Opening your file…', async signal => {
        const recipe = await readFiles(files, signal, part => say(`Reading your ${what}… ${Math.round(part * 100)}%`, true));
        signal.throwIfAborted();
        review(recipe, { from: pictures ? `your ${files.length > 1 ? 'photos' : 'photo'}` : files[0].name, own: true });
      }, error => {
        const again = actionButton('camera', pictures ? 'Try another picture' : 'Choose another file', () => camera.click(), { key: 'photo-again' });
        const type = actionButton('pencil', 'Type it in', () => typeIt(copy), { key: 'type-instead', class: `button ${error.reason === 'handwriting' ? 'primary' : ''}`.trim() });
        if (!online() && !['format', 'kind', 'handwriting'].includes(error.reason)) return help('You’re offline', `Reading a ${pictures ? 'picture' : 'file like this'} needs the internet the first time. Connect, then try again.`, button('Try again', () => photos(files), { kind: 'primary', key: 'try-again' }), type);
        if (error.reason === 'handwriting') return help('This looks handwritten', 'Handwriting is too hard for us to read, so the words would come out wrong. You can type it in instead, with your picture right there to copy from.', type, again);
        const [title, words] = error.reason === 'format' ? ['We couldn’t open that picture', 'Open it on your phone and take a screenshot of it, then add the screenshot here.']
          : error.reason === 'blank' ? ['We didn’t see any writing', 'Pick a photo or screenshot that shows the recipe’s words, or type it in.']
          : error.reason === 'kind' ? ['This kind of file can’t be opened here', 'Open it on your phone, select all the words, copy them, and paste them in the box above. A screenshot of it works too.']
          : pictures ? ['We couldn’t find a recipe in that', 'A screenshot of the ingredients and steps works best. You can pick a few screenshots at once. Or type it in.']
          : ['We couldn’t find a recipe in that file', 'Open it, copy the recipe part, and paste it in the box above. A screenshot of it works too.'];
        return help(title, words, again, type);
      });
    }

    /** One tap puts in whatever was copied: a link, words, or a picture. */
    async function pasteIn() {
      const clip = navigator.clipboard;
      try {
        let text = '';
        if (clip.read) {
          const items = await clip.read();
          const files = [];
          for (const item of items) {
            const type = item.types.find(kind => /^image\/|^application\/pdf$/.test(kind));
            if (type) files.push(new File([await item.getType(type)], `pasted.${type.split('/')[1]}`, { type }));
            else if (!text) {
              const words = item.types.find(kind => kind === 'text/uri-list') ?? item.types.find(kind => kind === 'text/plain');
              if (words) text = await (await item.getType(words)).text();
            }
          }
          if (files.length) { photos(files); return; }
        } else text = await clip.readText();
        text = text.trim();
        if (!text) { show(help('Nothing is copied yet', 'Copy the recipe, the link, or a picture first, then come back and tap Paste from clipboard.')); return; }
        box.value = text;
        label();
        start();
      } catch (error) {
        console.warn('Add a recipe: paste', error.message);
        show(help('Paste it in the box instead', 'Press and hold in the box above, then choose Paste.'));
        box.focus();
      }
    }

    box.addEventListener('input', label);
    box.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && (linkIn(box.value) || !isRecipe(box.value))) { event.preventDefault(); start(); } });
    // A pasted picture, file, link or recipe needs nothing more pressed.
    box.addEventListener('paste', event => {
      const files = [...event.clipboardData?.files ?? []];
      if (files.length) { event.preventDefault(); photos(files); return; }
      setTimeout(() => { label(); if (linkIn(box.value) || isRecipe(box.value.trim())) start(); });
    });
    label();
    if (query) queueMicrotask(start);
    if (given.length) queueMicrotask(() => photos(given));
    const draft = draftOf('new');
    const canPaste = Boolean(navigator.clipboard?.read || navigator.clipboard?.readText);
    return [
      dialogHeader('Add a recipe', null, close),
      h('div', { class: 'dialog-body', ondragover: event => event.preventDefault(), ondrop: event => {
        event.preventDefault();
        const files = [...event.dataTransfer.files];
        if (files.length) { photos(files); return; }
        const words = event.dataTransfer.getData('text/uri-list').split(/\r?\n/).find(line => line && !line.startsWith('#')) || event.dataTransfer.getData('text/plain');
        if (words.trim()) { box.value = words.trim(); label(); start(); }
      } },
        draft && h('p', { class: 'draft-note', role: 'status' }, h('span', {}, draft.title ? `You started “${draft.title}” and haven’t saved it.` : 'You started a recipe and haven’t saved it.'), linkButton('Finish it', () => swap(() => openEditor()), 'finish-draft')),
        h('div', { class: 'add-box' }, h('label', { for: 'paste' }, 'What do you want to make?'), h('div', { class: 'add-row' }, box, go),
          h('p', { class: 'muted', id: 'add-hint' }, 'Type a dish, or paste a link, an email or a recipe.')),
        // What a search finds sits right under the box it came from, above the other ways to add.
        status, out,
        h('div', { class: `add-ways ${canPaste ? 'three' : ''}`.trim(), role: 'group', 'aria-label': 'Other ways to add a recipe' }, camera,
          h('p', { class: 'add-or', 'aria-hidden': 'true' }, 'or'),
          actionButton('camera', 'Photo, screenshot or file', () => camera.click(), { key: 'photo' }),
          canPaste && actionButton('paste', 'Paste from clipboard', pasteIn, { key: 'paste-copied' }),
          actionButton('pencil', 'Type it in', () => swap(() => openEditor()), { key: 'by-hand' })))
    ];
  } });
  element.addEventListener('close', () => working.abort());
}
