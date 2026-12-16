import { h, button, openDialog, dialogHeader, plural, toast } from '../../app-kit/ui.js';
import { DISH_LABELS, PAPERS, paperFor, recipeArt } from '../art/scene.js';
import { problemsIn, saveRecipe, TITLE_LIMIT } from '../domain.js';
import { readRecipe } from '../importer.js';
import { draftOf, dropDraft, keepDraft } from '../drafts.js';
import { recipes, view, change, deleteRecipes } from '../state.js';
import { linkButton } from './parts.js';

const FIELDS = ['title', 'category', 'servings', 'prepTime', 'cookTime', 'tags', 'ingredients', 'steps', 'notes'];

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
function foundText({ ingredients, steps, notes, skipped }, title) {
  const read = `Found ${[ingredients && plural(ingredients, 'ingredient'), steps && plural(steps, 'step')].filter(Boolean).join(' and ') || 'no ingredients or steps'}.`;
  const rest = [notes > 0 && ` ${plural(notes, 'line')} went into Notes.`, skipped > 0 && ` Left out ${plural(skipped, 'line')} from the page that ${skipped === 1 ? 'was' : 'were'} not part of the recipe.`].filter(Boolean).join('');
  if (!ingredients) return `${steps ? `${read} No line looked like an ingredient.` : read}${rest} Type or paste the ingredients below, one per line.`;
  if (!steps) return `${read} No steps found.${rest} Add the steps below.`;
  return `${read}${rest} ${title ? 'Check the form below, then save.' : 'Give it a title below, then save.'}`;
}

/** Pasting fills in the form below straight away, and nothing is saved until the cook has looked it over. */
function pasteBox(onread) {
  const found = h('p', { role: 'status', class: 'found' });
  const input = h('textarea', { id: 'paste', key: 'paste', rows: 5, autofocus: true, placeholder: 'Corn bread\nServes 8\n\n1 cup cornmeal\n2 eggs\n\n1. Heat the oven to 400°F.' });
  const read = () => {
    if (!input.value.trim()) { input.focus(); return; }
    const result = readRecipe(input.value);
    found.textContent = foundText(result.found, result.title);
    fillIn.hidden = true;
    onread(result);
  };
  // Pasting fills in the form by itself. Only text typed here by hand needs a button.
  const fillIn = button('Fill in the form', read, { key: 'paste-read', hidden: true });
  input.addEventListener('input', event => { if (event.inputType !== 'insertFromPaste') fillIn.hidden = !input.value.trim(); });
  input.addEventListener('paste', () => setTimeout(read)); // Once the text has landed.
  return h('div', { class: 'paste wide' }, h('label', { for: 'paste' }, 'Paste a recipe here'), input, fillIn, found);
}

export function openEditor(recipe) {
  const id = recipe?.id ?? crypto.randomUUID();
  const place = recipe?.id ?? 'new';
  let leave = () => {};
  const { element } = openDialog({ label: recipe ? 'Edit recipe' : 'Add a recipe', className: 'editor', build: ({ close }) => {
    const cover = h('div', { class: 'live-cover', 'aria-hidden': 'true' });
    const counter = h('p', { class: 'counter' });
    const form = h('form', { novalidate: true, oninput: event => { clearProblem(event.target.name); drawCover(); keepSoon(); }, onsubmit: save });
    let drawing = 0;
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
        cover.replaceChildren(h('strong', {}, draft.title), recipeArt(draft, 'tile'));
      });
    }
    async function save(event) {
      event.preventDefault();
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
      finish();
      Object.assign(view, { query: '', category: '' });
      location.hash = `#recipe/${id}`;
    }
    const fill = result => {
      for (const name of FIELDS) { form.elements[name].value = result[name]; clearProblem(name); }
      drawCover();
      keepSoon();
    };
    // What is typed is kept as it goes, so Cancel, a stray tap or a reload loses nothing.
    const values = () => ({ ...Object.fromEntries(new FormData(form)), paste: form.querySelector('#paste')?.value ?? '' });
    const put = saved => { for (const [name, value] of Object.entries(saved)) { const input = name === 'paste' ? form.querySelector('#paste') : form.elements[name]; if (input) input.value = value; } drawCover(); };
    const changed = () => JSON.stringify(values()) !== original;
    let original = '';
    let keeping = 0;
    const keepSoon = () => { clearTimeout(keeping); keeping = setTimeout(() => (changed() ? keepDraft(place, values()) : dropDraft(place)), 300); };
    const finish = () => { leave = () => clearTimeout(keeping); dropDraft(place); close(); };
    leave = async () => {
      clearTimeout(keeping);
      if (!changed()) { dropDraft(place); return; }
      const kept = await keepDraft(place, values());
      const where = recipe ? 'Your changes are kept, but not saved yet. Choose Edit to go back to them.' : 'Your unfinished recipe is kept. Choose Add recipe to go back to it.';
      toast(kept ? where : 'This browser isn’t saving, so this will be lost if the page reloads.');
    };
    function draftNote(draft) {
      const note = h('p', { class: 'draft-note wide', role: 'status' });
      const say = (text, label, run) => note.replaceChildren(h('span', {}, text), linkButton(label, run, 'draft-action'));
      const restore = () => { put(draft); keepSoon(); say(recipe ? 'These changes are not saved yet.' : 'Here is the recipe you had started.', recipe ? 'Go back to the saved recipe' : 'Start a new one', clear); };
      const clear = () => { const before = values(); put(JSON.parse(original)); dropDraft(place); say('Cleared.', 'Undo', () => { draft = before; restore(); }); };
      restore();
      return note;
    }
    const remove = () => { finish(); location.hash = '#'; deleteRecipes([recipe], `${recipe.title} deleted.`); };
    form.append(
      dialogHeader(recipe ? 'Edit recipe' : 'Add a recipe', null, close),
      h('div', { class: 'editor-body' }, h('div', { class: 'cover-side' }, cover), h('div', { class: 'dialog-body form-grid' },
        !recipe && pasteBox(fill),
        field(recipe, 'title', 'Title', { wide: true }), field(recipe, 'servings', 'Serves or makes', { wide: true, max: 80, placeholder: '4 servings' }),
        field(recipe, 'ingredients', 'Ingredients, one per line', { wide: true, rows: 7 }), field(recipe, 'steps', 'Steps, one per line', { wide: true, rows: 7 }),
        h('details', { class: 'extras wide' }, h('summary', { key: 'extras' }, 'More: times, notes, section and cover'), h('div', { class: 'form-grid' },
          field(recipe, 'prepTime', 'Prep time', { max: 80, placeholder: '15 min' }), field(recipe, 'cookTime', 'Cook time', { max: 80, placeholder: '30 min' }), field(recipe, 'notes', 'Notes', { wide: true, rows: 3 }),
          field(recipe, 'category', 'Section', { max: 80, placeholder: 'Dinner' }), field(recipe, 'tags', 'Tags, separated by commas', { max: 240 }),
          choice(recipe, 'dish', 'Cover picture', Object.entries(DISH_LABELS)), choice(recipe, 'paper', 'Cover color', Object.entries(PAPERS).map(([value, { label }]) => [value, label])))))),
      h('footer', { class: 'dialog-foot' }, recipe && button('Delete', remove, { kind: 'quiet danger push' }), button('Cancel', close), h('button', { class: 'button primary', type: 'submit' }, 'Save recipe')));
    form.querySelector('[name=title]').after(counter);
    original = JSON.stringify(values());
    const draft = draftOf(place);
    if (draft) form.querySelector('.form-grid').prepend(draftNote(draft));
    drawCover();
    return [form];
  } });
  element.addEventListener('close', () => leave());
}
