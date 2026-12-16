/** What a first visit shows: sample spaces made of real, public sites. */
import { normalize } from './domain.js';

const link = (title, url, size, notes = '') => ({ title, url, notes, size });
const note = (text, size) => ({ kind: 'note', text, size });
const list = (title, size, ...items) => ({ kind: 'list', title, size, items: items.map(item => ({ text: item.replace(/^x /, ''), done: item.startsWith('x ') })) });
const clock = (zone, size = 'small') => ({ kind: 'clock', zone, size });

const SAMPLE = [
  ['Work', 'iris', [
    [2, link('Email', 'https://mail.google.com/', 'large', 'Inbox and daily replies')], [4, link('Calendar', 'https://calendar.google.com/', 'small')], [1, clock('America/Chicago')],
    [0, list('This week', 'tall', 'x Send the Miller estimate', 'Order door hardware', 'Call the printer', 'Update the price sheet')], [3, link('Canva', 'https://www.canva.com/', 'small')],
    [0, link('Drive', 'https://drive.google.com/', 'small')], [1, link('Google Maps', 'https://www.google.com/maps', 'small')],
    [4, link('Invoices', 'https://quickbooks.intuit.com/', 'wide', 'Send and track payments')], [0, note('Studio line is (913) 555-0142.\nAsk for Dana about billing.', 'wide')], [3, { ...link('Facebook', 'https://www.facebook.com/', 'small'), mark: 'chat' }], [1, clock('America/New_York')], [4, link('Home Depot', 'https://www.homedepot.com/', 'small')]
  ]],
  ['Home', 'coral', [
    [0, list('Groceries', 'tall', 'Coffee', 'x Olive oil', 'Lemons', 'Rice', 'Dish soap')], [1, link('Weather', 'https://www.weather.gov/', 'large', 'National Weather Service')], [2, link('Spotify', 'https://open.spotify.com/', 'small')], [3, link('Library', 'https://www.worldcat.org/', 'small', 'Find a book nearby')], [4, link('Photos', 'https://photos.google.com/', 'small')],
    [3, link('Serious Eats', 'https://www.seriouseats.com/', 'wide', 'Weeknight recipes')], [2, note('Furnace filter is 16 x 25 x 1.\nChanged in November.', 'wide')], [0, link('Zillow', 'https://www.zillow.com/', 'small')], [4, link('PBS', 'https://www.pbs.org/', 'small')], [1, clock('America/Denver')], [2, link('Kansas City Star', 'https://www.kansascity.com/', 'small')], [3, link('YMCA', 'https://www.ymca.org/', 'small')]
  ]],
  ['Learning', 'leaf', [
    [4, { ...link('TED', 'https://www.ted.com/', 'wide', 'A talk over lunch'), mark: 'video' }], [0, link('Cellwise', 'https://cellwise.app/', 'large', 'Five-minute Excel lessons')], [1, link('Wikipedia', 'https://www.wikipedia.org/', 'small')], [2, link('Project Gutenberg', 'https://www.gutenberg.org/', 'small')],
    [3, link('Khan Academy', 'https://www.khanacademy.org/', 'small')], [2, link('Duolingo', 'https://www.duolingo.com/', 'small')], [1, list('Reading next', 'wide', 'x Atomic Habits', 'The E-Myth Revisited', 'Profit First')], [0, clock('Asia/Tokyo')], [3, link('Internet Archive', 'https://archive.org/', 'small')],
    [4, note('Practice before email.\nTwenty minutes is enough.', 'wide')], [1, link('NPR', 'https://www.npr.org/', 'small')], [2, link('Coursera', 'https://www.coursera.org/', 'small')]
  ]],
  ['Weekend', 'sun', [
    [2, link('National Parks', 'https://www.nps.gov/', 'large', 'Trails, passes and alerts')], [1, link('Maps', 'https://www.openstreetmap.org/', 'small')], [3, link('Fandango', 'https://www.fandango.com/', 'small')], [0, list('Packing', 'tall', 'x Tent', 'Headlamp', 'Water filter', 'Rain jacket')],
    [4, link('Eventbrite', 'https://www.eventbrite.com/', 'wide', 'Around Kansas City')], [0, link('Garden guide', 'https://www.ksre.k-state.edu/', 'small')], [1, note('Cabin check-in is after 3.\nBring quarters for the showers.', 'wide')], [2, link('YouTube', 'https://www.youtube.com/', 'small')], [3, link('Strava', 'https://www.strava.com/', 'small')], [0, link('Goodreads', 'https://www.goodreads.com/', 'small')], [1, clock('Pacific/Honolulu')], [4, link('Recreation.gov', 'https://www.recreation.gov/', 'small')]
  ]]
];

export const starter = () => normalize({ settings: { arranged: true }, folders: SAMPLE.map(([name, color, tiles]) => ({ name, color, links: tiles.map(([tint, tile]) => ({ ...tile, tint, sample: true })) })) });
