import { h, button, openDialog, dialogHeader, plural, toast } from '../../app-kit/ui.js';
import { DISH_LABELS, PAPERS, paperFor, recipeArt } from '../art/scene.js';
import { mergeRecipes, normalize, problemsIn, saveRecipe, TITLE_LIMIT } from '../domain.js';
import { draftOf, dropDraft, keepDraft } from '../drafts.js';
import { nameFrom } from '../importer.js';
import { readFiles } from '../files.js';
import { recipes, view, change, deleteRecipes, findRecipe } from '../state.js';
import { play, rearrange } from '../motion.js';
import { goTo, linkButton } from './parts.js';

const FIELDS = ['title', 'category', 'servings', 'prepTime', 'cookTime', 'tags', 'ingredients', 'steps', 'notes', 'time', 'source'];

const lines = text => text.split('\n').map(line => line.trim()).filter(Boolean);
const field = (recipe, name, label, { wide, rows, max, placeholder } = {}) => {
  const value = [recipe?.[name] ?? ''].flat().join(rows ? '\n' : ', ');
  return h('div', { class: `field ${wide ? 'wide' : ''}` },
    h('label', { for: `recipe-${name}` }, label),
    h(rows ? 'textarea' : 'input', { id: `recipe-${name}`, name, placeholder, value, ...(rows ? { rows } : { type: 'text', maxlength: max, autocomplete: 'off' }) }),
    ['title', 'ingredients', 'steps'].includes(name) && h('p', { class: 'field-error', id: `${name}-error`, hidden: true }));
};
const choice = (recipe, name, label, options) => h('label', { class: 'field' }, h('span', {}, label), h('select', { name }, [['', 'Choose for me'], ...options].map(([value, text]) => h('option', { value, selected: (recipe?.[name] ?? '') === value }, text))));

/** What was read, and where everything else went, so nothing seems to vanish. */
function foundText({ ingredients = 0, steps = 0, notes = 0, skipped = 0 } = {}, title, named, photo = false) {
  const read = `Found ${[ingredients && plural(ingredients, 'ingredient'), steps && plural(steps, 'step')].filter(Boolean).join(' and ') || 'no ingredients or steps'}.`;
  const rest = [notes > 0 && ` ${plural(notes, 'line')} went into Notes.`, skipped > 0 && ` Left out ${plural(skipped, 'line')} that ${skipped === 1 ? 'wasn’t' : 'weren’t'} part of the recipe.`].filter(Boolean).join('');
  if (!ingredients) return `${steps ? `${read} No line looked like an ingredient.` : read}${rest} ${photo ? 'The ingredients weren’t in your picture. Add a screenshot of them, or type them below.' : 'Type or paste the ingredients below, one per line.'}`;
  if (!steps) return `${read}${rest} ${photo ? 'The steps weren’t in your picture. Add a screenshot of them, or type them below.' : 'No steps found. Add the steps below.'}`;
  return `${read}${rest} ${named ? `We named it “${named}”. Change the name if you like, then save.` : title ? 'Check the form below, then save.' : 'Give it a title below, then save.'}`;
}

/** What else the cook should know about what was read: a step cut off at a screenshot's edge, a second recipe waiting. */
function moreText({ recipe, from = '' }) {
  const last = String(recipe.steps ?? '').trim().split('\n').at(-1) ?? '';
  const more = recipe.more ?? [];
  return [
    /^your photo/.test(from) && last && !/[.!)]$/.test(last) && 'The last step looks cut off. You can add another screenshot of the rest.',
    /^your photo/.test(from) && /(?:^|\n)\? /.test(recipe.ingredients ?? '') && 'An amount was too small to read: fix the “?” in Ingredients.',
    recipe.found?.also && `This page also has “${recipe.found.also}”. It’s in Notes so nothing is lost.`,
    more.length === 1 && `There is 1 more recipe in what you added. “${more[0].title || 'The next one'}” opens when you save this one.`,
    more.length > 1 && `There are ${more.length} more recipes in what you added. The next one opens when you save this one.`
  ].filter(Boolean).map(text => ` ${text}`).join('');
}

/**
 * `found` is a recipe read from somewhere else. It fills the form, and nothing is saved until the cook has looked it over.
 * `picture` is a photo that couldn't be read, shown at the top of the form to copy from.
 */
export function openEditor(recipe, found, { picture } = {}) {
  const id = recipe?.id ?? crypto.randomUUID();
  const place = recipe?.id ?? 'new';
  let leave = () => {};
  const { element } = openDialog({ label: recipe ? 'Edit recipe' : 'Add a recipe', className: 'editor', backCloses: true, build: ({ close }) => {
    const title = h('strong', {});
    const cover = h('div', { class: 'live-cover', 'aria-hidden': 'true' }, title);
    const counter = h('p', { class: 'counter' });
    const form = h('form', { novalidate: true, oninput: event => { clearProblem(event.target.name); drawCover(); keepSoon(); }, onsubmit: save });
    let drawing = 0;
    let painting = 0;
    function showProblem(name, message) {
      const input = form.elements[name];
      const note = form.querySelector(`#${name}-error`);
      note.textContent = message;
      note.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', note.id);
    }
    function clearProblem(name) {
      const note = form.querySelector(`#${CSS.escape(name)}-error`);
      if (!note || note.hidden) return;
      note.hidden = true;
      form.elements[name].removeAttribute('aria-invalid');
      form.elements[name].removeAttribute('aria-describedby');
    }
    // The cover is drawn from what is typed, so it changes as ingredients go in.
    function drawCover() {
      cancelAnimationFrame(drawing);
      drawing = requestAnimationFrame(() => {
        const input = Object.fromEntries(new FormData(form));
        const { length } = input.title.trim();
        counter.textContent = length > TITLE_LIMIT - 30 ? `${length} of ${TITLE_LIMIT} characters` : '';
        const draft = { ...input, title: input.title.trim() || 'New recipe', ingredients: lines(input.ingredients) };
        const { paper, ink } = paperFor(draft);
        cover.parentElement.style.setProperty('--paper', paper);
        cover.parentElement.style.setProperty('--on-paper', ink);
        cover.style.setProperty('--fit', draft.title.length < 18 ? 1 : draft.title.length < 34 ? .76 : draft.title.length < 70 ? .56 : .42);
        title.textContent = draft.title;
        clearTimeout(painting);
        painting = setTimeout(paint, cover.children.length > 1 ? 180 : 0, draft);
      });
    }
    // The picture waits for a pause in the typing, then its pieces slide to where they now belong.
    function paint(draft) {
      const before = cover.querySelector('svg');
      const art = recipeArt(draft, 'tile');
      if (before?.innerHTML === art.innerHTML) return;
      cover.append(art);
      rearrange(before, art);
      before?.remove();
    }
    async function save(event) {
      event.preventDefault();
      // One save at a time, so a double tap on Save gives one save and one message.
      if (form.getAttribute('aria-busy') === 'true') return;
      form.setAttribute('aria-busy', 'true');
      try { await saveNow(); } finally { form.removeAttribute('aria-busy'); }
    }
    /** An export of many recipes: save them all at once rather than one form after another. */
    async function saveAll() {
      const input = Object.fromEntries(new FormData(form));
      const problems = Object.entries(problemsIn(input, recipe));
      if (problems.length) { await saveNow(); return; }
      const all = normalize([{ ...input, id }, ...found.recipe.more.map(other => ({ ...other, id: crypto.randomUUID() }))]);
      if (!await change(recipes, list => mergeRecipes(list, all), `Added ${plural(all.length, 'recipe')}.`)) return;
      finish();
      Object.assign(view, { query: '', category: '' });
      goTo('#');
    }
    async function saveNow() {
      const input = Object.fromEntries(new FormData(form));
      const update = list => saveRecipe(list, input, id);
      const problems = Object.entries(problemsIn(input, recipe));
      for (const name of ['title', 'ingredients', 'steps']) clearProblem(name);
      if (problems.length) {
        for (const [name, message] of problems) showProblem(name, message);
        const first = form.elements[problems[0][0]];
        first.closest('.field').scrollIntoView({ block: 'center' });
        first.focus({ preventScroll: true });
        return;
      }
      if (!await change(recipes, update, 'Recipe saved.')) return;
      // Several recipes came in at once: the next one opens, filled in, once this one is saved.
      const [after, ...rest] = found?.recipe.more ?? [];
      if (after) element.addEventListener('close', () => setTimeout(() => openEditor(null, { ...found, back: null, recipe: { ...after, more: rest } })), { once: true });
      finish();
      Object.assign(view, { query: '', category: '' });
      goTo(`#recipe/${id}`);
    }
    const fill = result => {
      for (const name of FIELDS) { form.elements[name].value = [result[name] ?? ''].flat().join(name === 'tags' ? ', ' : '\n'); clearProblem(name); }
      drawCover();
      keepSoon();
    };
    // What is typed is kept as it goes, so Cancel, a stray tap or a reload loses nothing.
    const values = () => ({ ...Object.fromEntries(new FormData(form)), });
    const put = saved => { for (const [name, value] of Object.entries(saved)) { const input = form.elements[name]; if (input) input.value = value; } drawCover(); };
    const changed = () => JSON.stringify(values()) !== original;
    let original = '';
    let keeping = 0;
    const keepSoon = () => { clearTimeout(keeping); keeping = setTimeout(() => (changed() ? keepDraft(place, values()) : found || dropDraft(place)), 300); };
    const finish = () => { leave = () => clearTimeout(keeping); dropDraft(place); close(); };
    leave = async () => {
      clearTimeout(keeping);
      if (!changed()) { if (!found) dropDraft(place); return; }
      const kept = await keepDraft(place, values());
      const where = recipe ? 'Your changes are kept, but not saved yet. Choose Edit to go back to them.' : 'Your unfinished recipe is kept. Choose Add recipe to go back to it.';
      toast(kept ? where : 'This browser isn’t saving, so this will be lost if the page reloads.');
    };
    function draftNote(draft) {
      const note = h('p', { class: 'draft-note wide', role: 'status' });
      const say = (text, label, run) => { note.replaceChildren(h('span', {}, text), linkButton(label, run, 'draft-action')); play(note, [{ opacity: .2 }, {}]); };
      const restore = () => { put(draft); keepSoon(); say(recipe ? 'These changes are not saved yet.' : 'Here is the recipe you had started.', recipe ? 'Go back to the saved recipe' : 'Start a new one', clear); };
      const clear = () => { const before = values(); put(JSON.parse(original)); dropDraft(place); say('Cleared.', 'Undo', () => { draft = before; restore(); }); };
      restore();
      return note;
    }
    // Undo puts the recipe back and opens it again, where the cook was when they deleted it.
    const remove = () => { finish(); goTo('#'); deleteRecipes([recipe], `${recipe.title} deleted.`, () => { if (findRecipe(recipe.id)) location.hash = `#recipe/${recipe.id}`; }); };
    form.append(
      dialogHeader(recipe ? 'Edit recipe' : 'Add a recipe', null, close),
      h('div', { class: 'editor-body' }, h('div', { class: 'cover-side' }, cover), h('div', { class: 'dialog-body form-grid' },
        field(recipe, 'title', 'Title', { wide: true }), h('input', { type: 'hidden', name: 'time', value: recipe?.time ?? '' }), h('input', { type: 'hidden', name: 'source', value: recipe?.source ?? '' }), field(recipe, 'servings', 'Serves or makes', { wide: true, max: 80, placeholder: '4 servings' }),
        field(recipe, 'ingredients', 'Ingredients, one per line', { wide: true, rows: 7 }), field(recipe, 'steps', 'Steps, one per line', { wide: true, rows: 7 }),
        h('details', { class: 'extras wide' }, h('summary', { key: 'extras' }, 'More: times, notes, section and cover'), h('div', { class: 'form-grid' },
          field(recipe, 'prepTime', 'Prep time', { max: 80, placeholder: '15 min' }), field(recipe, 'cookTime', 'Cook time', { max: 80, placeholder: '30 min' }), field(recipe, 'notes', 'Notes', { wide: true, rows: 3 }),
          field(recipe, 'category', 'Section', { max: 80, placeholder: 'Dinner' }), field(recipe, 'tags', 'Tags, separated by commas', { max: 240 }),
          choice(recipe, 'dish', 'Cover picture', Object.entries(DISH_LABELS)), choice(recipe, 'paper', 'Cover color', Object.entries(PAPERS).map(([value, { label }]) => [value, label])))))),
      h('footer', { class: 'dialog-foot' }, recipe && button('Delete', remove, { kind: 'quiet danger push' }), button(recipe ? 'Close without saving' : 'Keep for later', close), h('button', { class: 'button primary', type: 'submit' }, 'Save recipe')));
    form.querySelector('[name=title]').after(counter);
    original = JSON.stringify(values());
    const draft = draftOf(place);
    if (found) {
      const named = !found.recipe.title && found.recipe.found?.steps && nameFrom(found.recipe.ingredients);
      if (named) found = { ...found, recipe: { ...found.recipe, title: named } };
      const many = (found.recipe.more?.length ?? 0) > 0;
      const photo = /^your photo/.test(found.from ?? '');
      const said = h('span', {}, `${found.from ? `From ${found.from}. ` : ''}${foundText(found.recipe.found, found.recipe.title, named, photo)}${moreText(found)}`);
      const lastStep = String(found.recipe.steps ?? '').trim().split('\n').at(-1) ?? '';
      const short = !found.recipe.found?.steps ? 'steps' : !found.recipe.found?.ingredients ? 'ingredients' : lastStep && !/[.!)]$/.test(lastStep) ? 'rest' : '';
      /** Another screenshot of the same recipe (the steps under the ingredients): its lines join the form, none twice. */
      const addMore = () => {
        const pick = h('input', { type: 'file', accept: 'image/*,.heic,.heif', multiple: true, hidden: true });
        pick.addEventListener('change', async () => {
          const files = [...pick.files]; pick.remove();
          if (!files.length) return;
          said.textContent = 'Reading your screenshot… The first one takes longest.';
          try {
            const more = await readFiles(files, null, part => { said.textContent = `Reading your screenshot… ${Math.round(part * 100)}%`; });
            const join = (name, text) => {
              const box = form.elements[name]; const have = lines(box.value); const seen = new Set(have.map(line => line.toLowerCase()));
              const added = lines(text ?? '').filter(line => !seen.has(line.toLowerCase()));
              // A step cut off at the bottom of the first screenshot carries on at the top of the next.
              if (name === 'steps' && have.length && added.length && !/[.!)]$/.test(have.at(-1)) && /^[a-z]/.test(added[0])) have[have.length - 1] += ` ${added.shift()}`;
              box.value = [...have, ...added].join('\n'); box.dispatchEvent(new Event('input', { bubbles: true }));
              return added.length;
            };
            const steps = join('steps', more.steps); const ingredients = join('ingredients', more.ingredients);
            if (!form.elements.title.value.trim() && more.title) form.elements.title.value = more.title;
            if (steps || ingredients) form.querySelector('[data-key="add-screenshot"]')?.remove();
            said.textContent = steps || ingredients ? `Added ${[ingredients && plural(ingredients, 'ingredient'), steps && plural(steps, 'step')].filter(Boolean).join(' and ')} from your screenshot. Check the form below, then save.` : 'Nothing new was in that screenshot. Try another, or type the rest below.';
          } catch { said.textContent = 'We couldn’t read that screenshot. Try another, or type the rest below.'; }
        });
        form.append(pick); pick.click();
      };
      const note = h('p', { class: 'found wide', role: 'status' }, said,
        photo && short && linkButton(short === 'rest' ? 'Add a screenshot of the rest' : `Add a screenshot of the ${short}`, addMore, 'add-screenshot'),
        many && linkButton(`Save all ${found.recipe.more.length + 1} recipes now`, () => saveAll(), 'save-all'),
        found.back && linkButton('Back to the results', () => { element.addEventListener('close', () => found.back(), { once: true }); close(); element.remove(); }, 'results'),
        draft && linkButton(`Go back to ${draft.title ? `“${draft.title}”` : 'the one you started'}`, () => { note.replaceWith(draftNote(draft)); }, 'earlier-draft'));
      form.querySelector('.form-grid').prepend(note);
      fill(found.recipe);
      // With no name for it, the title is the one thing left to do, so the cursor is already there.
      if (!found.recipe.title) form.elements.title.autofocus = true;
      else if (named) form.elements.title.addEventListener('focus', event => event.target.select(), { once: true });
      // A search result can be found again, so it isn't kept until it is changed. Nor is a pasted one while it would replace a recipe the cook started earlier.
      if (!found.own || draft) { clearTimeout(keeping); original = JSON.stringify(values()); }
    } else if (draft) form.querySelector('.form-grid').prepend(draftNote(draft));
    // A picture that couldn't be read stays on screen, to copy from while typing.
    if (picture) form.querySelector('.form-grid').prepend(h('figure', { class: 'copy-from wide' }, h('a', { href: picture, target: '_blank', key: 'copy-from' }, h('img', { src: picture, alt: 'Your picture of the recipe. Tap to see it bigger.' })), h('figcaption', {}, 'Your picture, to copy from. Tap it to see it bigger.')));
    drawCover();
    return [form];
  } });
  element.addEventListener('close', () => leave());
}
