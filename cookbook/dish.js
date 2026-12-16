/** Which kind of dish a title names. English puts it last ("taco soup" is a soup), so the latest word wins. */
const DISH_WORDS = [
  ['pancakes', /pancake|flapjack|crepe|blini/], ['cookies', /cookie|macaroon|shortbread|gingersnap|snickerdoodle/], ['biscuits', /biscuit|scone/], ['tacos', /taco|tostada/],
  ['bake', /casserole|\bbake\b|gratin|lasagn[ae]|moussaka|enchiladas?|cannelloni|manicotti|meat ?loaf|pastitsio|shepherd'?s pie|cottage pie|parmigiana|\bstrata\b|\bkugel\b|\btian\b|baked (?:ziti|beans|pasta)/],
  ['muffins', /muffins?|cupcakes?|fairy cakes?|popovers?|madeleines?|friands?/], ['cake', /\b(?:cakes?|cheesecakes?|gateaux?|tortes?|bundt|roulade|tiramisu)\b/],
  ['tart', /\b(?:tarts?|galettes?|cobblers?|crumbles?|crisp)\b/], ['pie', /\b(?:pies?|pasty|pasties|quiche|tourti[eè]re|b?pastilla|b[oö]rek|spanakopita|strudel)\b/],
  ['squares', /\b(?:brownies?|blondies?|bars|squares|fudge|flapjacks?|traybake|toffee|brittle|cand(?:y|ies)|truffles|nougat|halva|barfi|burfi|caramels|lamingtons?|turkish delight|marshmallows?)\b/],
  ['pudding', /\b(?:puddings?|custards?|mousse|panna cotta|flan|cr[eè]me br[uû]l[eé]e|ice cream|gelato|sorbet|sherbet|parfait|trifle|syllabub|porridge|oatmeal|congee|kheer|payasam|granola|muesli|halwa|kulfi|semifreddo|posset|zabaglione|tapioca|jello|gelatin)\b/],
  ['jar', /\b(?:jams?|jelly|marmalade|chutney|pickles?|pickled|relish|preserves?|conserve|curd|ketchup|mayonnaise|mayo|aioli|dressing|vinaigrette|pesto|(?:peanut|apple|nut|herb|compound) butter|kimchi|sauerkraut|syrup|achaar?|seasoning|spice (?:mix|blend|rub)|masala|powder|stock)\b/],
  ['dip', /\b(?:dips?|hummus|houmous|guacamole|baba gh?anou?sh|tzatziki|raita|tapenade|p[aâ]t[eé]|muhammara|labneh|spread)\b/],
  ['loaf', /\b(?:bread|cornbread|loaf|focaccia|brioche|sourdough|baguette|challah|naan|roti|chapatti?|flatbread|pitas?|parathas?|ciabatta|soda bread|damper|bannock|injera|lavash|tortillas?)\b/],
  ['stew', /goulash|stew|stroganoff|\bchill?i\s*$|\bmac(?:aroni)? (?:and|n|&) cheese|chop suey|\bhotdish\b/], ['soup', /soup|chowder|bisque|broth|ramen|\bpho\b|minestrone|gazpacho/],
  ['tray', /sheet[- ]pan|tray ?bake|roast/], ['skillet', /skillet|shakshuka|frittata|\beggs?\b|omelet/], ['pasta', /pasta|spaghetti|linguine|fettuccine|carbonara|bolognese/],
  ['salad', /(?<!(?:potato|pasta|macaroni|fruit|egg|tuna|chicken) )salad|slaw/], ['sauce', /sauce|ragu|salsa|marinara|gravy/], ['rice', /\b(?:rice|curry|risotto|paella|biryani|dal)\b/], ['drink', /lemonade|smoothie|cocktail|\btea\b|coffee|punch|spritz|margarita/]
];
/** Dishes with no picture of their own. They are still the head of a title, so "coffee cake" is not a coffee. */
const OTHERS = /\b(?:pizza|burgers?|sandwich(?:es)?|burritos?|salad|wings|ribs|meatballs?|dumplings?|toast|noodles|kebabs?|hash|roll-?ups?|sliders|rolls)\b/;

/** The dish in some words, 'other' for one we know but have not drawn, or '' for none at all. */
export function dishNamed(text) {
  const [main] = text.toLowerCase().split(/\s+(?:with|in|over|on|for|from)\s+/);
  const latest = [...DISH_WORDS, ['other', OTHERS]].map(([dish, pattern]) => {
    const found = [...main.matchAll(new RegExp(pattern, 'g'))].at(-1);
    return { dish, end: found ? found.index + found[0].length : -1 };
  }).sort((a, b) => b.end - a.end)[0];
  return latest.end < 0 ? '' : latest.dish;
}
