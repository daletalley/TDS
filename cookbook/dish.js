/** Which kind of dish a title names. English puts it last ("taco soup" is a soup), so the latest word wins. */
const DISH_WORDS = [
  ['pancakes', /pancake|flapjack|crepe|blini/], ['cookies', /cookie|macaroon|shortbread|gingersnap|snickerdoodle/], ['biscuits', /biscuit|scone/], ['tacos', /taco|tostada/],
  ['tart', /\b(?:tart|pie|galette|cobbler|crumble)\b/], ['loaf', /\b(?:bread|cornbread|loaf|focaccia|brioche|sourdough|baguette)\b/],
  ['stew', /goulash|stew|stroganoff|\bchill?i\s*$|\bmac(?:aroni)? (?:and|n|&) cheese|chop suey|\bhotdish\b/], ['soup', /soup|chowder|bisque|broth|ramen|\bpho\b|minestrone|gazpacho/],
  ['tray', /sheet[- ]pan|tray ?bake|roast/], ['skillet', /skillet|shakshuka|frittata|\beggs?\b|omelet/], ['pasta', /pasta|spaghetti|linguine|fettuccine|carbonara|bolognese/],
  ['salad', /(?<!(?:potato|pasta|macaroni|fruit|egg|tuna|chicken) )salad|slaw/], ['sauce', /sauce|ragu|salsa|marinara|gravy/], ['rice', /\b(?:rice|curry|risotto|paella|biryani|dal)\b/], ['drink', /lemonade|smoothie|cocktail|\btea\b|coffee|punch|spritz|margarita/]
];
/** Dishes with no picture of their own. They are still the head of a title, so "coffee cake" is not a coffee. */
const OTHERS = /\b(?:cake|cheesecake|quiche|lasagn[ae]|casserole|meatloaf|pizza|burgers?|sandwich(?:es)?|burritos?|enchiladas?|brownies?|muffins?|pudding|fudge|dip|salad|jam|wings|ribs|meatballs?|dumplings?|dressing|toast|noodles|kebabs?|pot pie|bars|hash|roll-?ups?|sliders|rolls)\b/;

/** The dish in some words, 'other' for one we know but have not drawn, or '' for none at all. */
export function dishNamed(text) {
  const [main] = text.toLowerCase().split(/\s+(?:with|in|over|on|for|from)\s+/);
  const latest = [...DISH_WORDS, ['other', OTHERS]].map(([dish, pattern]) => {
    const found = [...main.matchAll(new RegExp(pattern, 'g'))].at(-1);
    return { dish, end: found ? found.index + found[0].length : -1 };
  }).sort((a, b) => b.end - a.end)[0];
  return latest.end < 0 ? '' : latest.dish;
}
