import { h, button, dialogHeader, icon, openDialog, render } from '../../app-kit/ui.js';
import { draftOf } from '../drafts.js';
import { readRecipe } from '../importer.js';
import { fromMeal, linkIn, mealPhoto, readLink, searchMeals } from '../online.js';
import { readPhotos } from '../photo.js';
import { play } from '../motion.js';
import { openEditor } from './editor.js';
import { actionButton, goTo, linkButton, picture } from './parts.js';
import { findInLibrary, loadLibrary } from '../library.js';
import { totalTime } from '../domain.js';

const SHOWN = 8;
/** A name to look up, or the recipe itself? Anything with several lines, or a long one, is a recipe. */
const isRecipe = text => /\S\s*\n\s*\S/.test(text) || text.length > 90;

/**
 * The one way in: a dish to look up, a link, a photo, or the recipe itself. The box works out which it was given, and
 * every route ends at the same form, filled in and ready to check.
 */
export function openAdd({ query = '' } = {}) {
  let working = new AbortController();
  const { element } = openDialog({ label: 'Add a recipe', className: 'add', backCloses: true, build: ({ close }) => {
    const out = h('div', { class: 'add-out' });
    const status = h('p', { class: 'add-status', role: 'status' });
    const go = button('Search', () => start(), { kind: 'primary', key: 'paste-read' });
    const box = h('textarea', { id: 'paste', key: 'paste', rows: 1, enterkeyhint: 'search', autofocus: true, value: query, placeholder: 'Banana bread', 'aria-describedby': 'add-hint' });
    const camera = h('input', { type: 'file', accept: 'image/*,.txt', multiple: true, hidden: true, id: 'photo', onchange: event => { photos([...event.target.files]); event.target.value = ''; } });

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
    const review = (recipe, { from = '', own = false, back } = {}) => swap(() => openEditor(null, { recipe, from, own, back }));
    const label = () => { const text = box.value.trim(); go.querySelector('span').textContent = linkIn(text) ? 'Get recipe' : isRecipe(text) ? 'Use this' : 'Search'; };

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
        render(out, ...sorry(error));
        bringIn(out.children);
      }
    }
    const offline = () => (navigator.onLine ? '' : 'You’re offline. ');
    function start() {
      const text = box.value.trim();
      if (!text) { box.focus(); return; }
      const link = linkIn(text);
      if (link) openLink(link); else if (isRecipe(text)) review(readRecipe(text), { own: true }); else lookUp(text);
    }
    const openLink = link => attempt('Getting the recipe. This can take a few seconds.', async signal => review(await readLink(link, signal), { from: new URL(link).hostname.replace(/^www\./, '') }), () => [
      h('div', { class: 'add-help' }, h('h3', {}, offline() ? 'You’re offline' : 'That site won’t share its recipe'),
        h('p', {}, offline() ? 'Connect to the internet and try again.' : 'Some sites block this. You can still add it: open the page, copy all of it, and paste it in the box above. We’ll pick out the recipe. A screenshot works too.'),
        !offline() && h('a', { class: 'button', href: link, target: '_blank', rel: 'noopener noreferrer', key: 'open-link', onclick: () => { box.value = ''; label(); } }, 'Open the page'))]);
    /** The library answers at once and needs no service. TheMealDB's results are added after, if it answers. */
    const lookUp = words => attempt('Searching…', async signal => {
      await loadLibrary().catch(() => null);
      signal.throwIfAborted();
      const ours = findInLibrary(words);
      const list = h('ul', { class: 'found-list' });
      const meals = [];
      const rows = () => [
        ...ours.map(recipe => ({ key: `library-${recipe.id}`, art: picture(recipe, 'dish'), title: recipe.title, detail: [recipe.category, totalTime(recipe), 'From the recipe library'].filter(Boolean).join(', '), run: () => swap(() => goTo(`#recipe/${recipe.id}`)) })),
        ...meals.map(meal => ({ key: `meal-${meal.idMeal}`, art: h('img', { src: mealPhoto(meal), alt: '', width: 64, height: 64, loading: 'lazy' }), title: meal.strMeal, detail: [meal.strArea, meal.strCategory === 'Miscellaneous' ? '' : meal.strCategory, 'TheMealDB'].filter(Boolean).join(', '), run: () => review(fromMeal(meal), { from: 'TheMealDB', back: () => openAdd({ query: words }) }) }))];
      let count = SHOWN;
      const show = () => render(list, rows().slice(0, count).map(row => h('li', {}, h('button', { type: 'button', key: row.key, onclick: row.run }, row.art, h('span', {}, h('strong', {}, row.title), h('span', {}, row.detail)), icon('plus')))));
      const more = () => { const total = rows().length; return total > count && linkButton(`Show all ${total}`, event => { const before = count; count = total; show(); bringIn([...list.children].slice(before)); event.target.closest('button').remove(); list.children[before]?.querySelector('button').focus(); }, 'more-meals'); };
      const credits = () => h('p', { class: 'credit' }, ours.length > 0 && ['Library recipes from the ', h('a', { href: 'https://en.wikibooks.org/wiki/Cookbook:Table_of_Contents', target: '_blank', rel: 'noopener noreferrer' }, 'Wikibooks Cookbook'), meals.length ? '. ' : '.'], meals.length > 0 && ['Recipes and photos from ', h('a', { href: 'https://www.themealdb.com/', target: '_blank', rel: 'noopener noreferrer' }, 'TheMealDB'), '.']);
      const draw = () => { show(); render(out, list, more(), credits()); };
      if (ours.length) {
        say(ours.near ? `Nothing in the library is called “${words}”. These are the closest.` : 'Pick one to open it.');
        draw();
        bringIn(list.children);
      }
      const online = await searchMeals(words, signal).catch(error => { if (signal.aborted) throw error; return null; });
      signal.throwIfAborted();
      const found = online?.meals ?? [];
      if (!ours.length && !found.length) { say(online ? `No recipes found for “${words}”. Try one word, like “chicken”, or paste a link to a recipe you like.` : `${offline()}Nothing in the recipe library matches “${words}”, and the online search isn’t answering. Try one word, or paste a recipe.`); return; }
      if (!found.length) return;
      const before = list.children.length;
      meals.push(...found);
      if (!ours.length) say(online.close ? `Nothing called exactly “${words}”. These are close.` : 'Pick one to see it and save it.');
      draw();
      bringIn([...list.children].slice(before));
    }, () => [h('p', { class: 'add-help' }, `${offline() || 'The recipe search isn’t answering. '}You can still paste a recipe or type it in.`)]);
    function photos(files) {
      if (!files.length) return;
      const written = files.find(file => /^text\/|\.txt$/i.test(file.type || file.name));
      if (written) { written.text().then(text => review(readRecipe(text), { own: true })); return; }
      const what = files.length > 1 ? 'photos' : 'photo';
      attempt(`Reading your ${what}. The first one takes longest.`, async signal => {
        const text = await readPhotos(files, signal, part => say(`Reading your ${what}… ${Math.round(part * 100)}%`, true));
        signal.throwIfAborted();
        const recipe = readRecipe(text);
        if (!recipe.found.ingredients && !recipe.found.steps) throw new Error('No recipe in the picture');
        review(recipe, { from: `your ${what}`, own: true });
      }, () => [h('div', { class: 'add-help' }, h('h3', {}, offline() ? 'You’re offline' : 'We couldn’t read a recipe in that'), h('p', {}, offline() ? 'Reading a photo needs the internet the first time.' : 'Try a straight, close, well-lit picture of printed text. Handwriting usually won’t work.'))]);
    }

    box.addEventListener('input', label);
    box.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !isRecipe(box.value)) { event.preventDefault(); start(); } });
    // A pasted picture, link or recipe needs nothing more pressed.
    box.addEventListener('paste', event => {
      const files = [...event.clipboardData?.files ?? []].filter(file => file.type.startsWith('image/'));
      if (files.length) { event.preventDefault(); photos(files); return; }
      setTimeout(() => { label(); if (linkIn(box.value) || isRecipe(box.value.trim())) start(); });
    });
    label();
    if (query) queueMicrotask(start);
    const draft = draftOf('new');
    return [
      dialogHeader('Add a recipe', null, close),
      h('div', { class: 'dialog-body', ondragover: event => event.preventDefault(), ondrop: event => { const files = [...event.dataTransfer.files]; if (files.length) { event.preventDefault(); photos(files); } } },
        draft && h('p', { class: 'draft-note', role: 'status' }, h('span', {}, draft.title ? `You started “${draft.title}” and haven’t saved it.` : 'You started a recipe and haven’t saved it.'), linkButton('Finish it', () => swap(() => openEditor()), 'finish-draft')),
        h('div', { class: 'add-box' }, h('label', { for: 'paste' }, 'What do you want to make?'), h('div', { class: 'add-row' }, box, go),
          h('p', { class: 'muted', id: 'add-hint' }, 'Type a dish to look it up, or paste a link or a whole recipe.')),
        // What a search finds sits right under the box it came from, above the other ways to add.
        status, out,
        h('div', { class: 'add-ways', role: 'group', 'aria-label': 'Other ways to add a recipe' }, camera,
          h('p', { class: 'add-or', 'aria-hidden': 'true' }, 'or'),
          actionButton('camera', 'Photo or screenshot', () => camera.click(), { key: 'photo' }),
          actionButton('pencil', 'Type it in myself', () => swap(() => openEditor()), { key: 'by-hand' })))
    ];
  } });
  element.addEventListener('close', () => working.abort());
}
