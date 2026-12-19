// The questions, and how an answer is matched and scored. Used by the game and by the backend.
import bank from './bank.json' with { type: 'json' };

export type Points = 10 | 25 | 45 | 70 | 100;
export interface Question {
  id: string;
  prompt: string;
  /** Our first guess at how rare each answer is. "a|b|c" are spellings of one answer; the first is shown. */
  answers: Record<Points, string[]>;
}
export interface Answer { name: string; points: number }
/** What the player is told about an answer. `share` is the part of all players who gave it, 0..1. */
export interface Verdict { valid: boolean; name: string; points: number; share?: number; /** A short remark from the judge. */ note?: string }

export const TIERS: Points[] = [10, 25, 45, 70, 100];
export const ROUNDS = 7;
export const METRES_PER_POINT = 10;

const WRITTEN: Question[] = [
  {
    id: 'reindeer', prompt: 'Name a famous Christmas reindeer', answers: {
      10: ['Rudolph|rudolf'],
      25: ['Dasher', 'Dancer', 'Blitzen'],
      45: ['Prancer', 'Comet', 'Cupid'],
      70: ['Vixen', 'Donner|donder|dunder', 'Sven'],
      100: ['Olive', 'Robbie', 'Chet'],
    },
  },
  {
    id: 'tree', prompt: 'Name something you put on a Christmas tree', answers: {
      10: ['Star', 'Bauble|ball|ornament|christmas ball', 'Lights|fairy lights|led lights|string lights'],
      25: ['Tinsel', 'Angel', 'Candy cane', 'Bell|jingle bell'],
      45: ['Ribbon|bow', 'Garland', 'Snowflake', 'Candle', 'Santa|santa claus', 'Snow|fake snow|cotton'],
      70: ['Pinecone|pine cone', 'Popcorn', 'Gingerbread man|gingerbread', 'Stocking|sock', 'Icicle', 'Beads', 'Snowman', 'Reindeer', 'Gift|present', 'Chocolate'],
      100: ['Paper chain', 'Pickle|gherkin', 'Dried orange|orange slice|orange', 'Cinnamon stick|cinnamon', 'Bird|robin|dove', 'Photo|picture', 'Nutcracker', 'Drum', 'Acorn', 'Cranberry', 'Walnut|nut', 'Feather', 'Apple', 'Heart', 'Trumpet'],
    },
  },
  {
    id: 'movie', prompt: 'Name a Christmas movie', answers: {
      10: ['Home Alone', 'Elf', 'The Grinch|how the grinch stole christmas|grinch'],
      25: ['The Polar Express', 'Die Hard', 'Love Actually', 'A Christmas Carol|disneys a christmas carol', 'The Nightmare Before Christmas', 'Home Alone 2|home alone 2 lost in new york|lost in new york'],
      45: ['The Santa Clause|santa clause|santa claus', "It's a Wonderful Life", 'Miracle on 34th Street', 'Klaus', 'Jingle All the Way', 'The Holiday', 'Arthur Christmas', 'The Christmas Chronicles'],
      70: ['White Christmas', 'Bad Santa', 'Gremlins', 'Fred Claus', 'A Christmas Story', 'Christmas Vacation|national lampoons christmas vacation', 'Scrooged', 'Four Christmases', 'The Muppet Christmas Carol|muppets christmas carol', 'Krampus', 'Last Christmas', 'Violent Night', 'Red One', 'Frosty the Snowman', 'Rudolph the Red-Nosed Reindeer|rudolph', 'Noelle', 'The Princess Switch', 'Deck the Halls'],
      100: ['Rise of the Guardians', 'Tokyo Godfathers', "The Bishop's Wife", 'Holiday Inn', 'Black Christmas', 'Rare Exports', 'Meet Me in St. Louis|meet me in saint louis', 'Joyeux Noel', 'The Snowman', 'The Apartment', 'Anna and the Apocalypse', 'The Shop Around the Corner', 'Batman Returns', 'Edward Scissorhands', 'The Family Stone', 'The Preacher\'s Wife', 'Carol', 'The Holdovers'],
    },
  },
  {
    id: 'song', prompt: 'Name a Christmas song or carol', answers: {
      10: ['Jingle Bells', 'Silent Night', 'All I Want for Christmas Is You|all i want for christmas', 'We Wish You a Merry Christmas'],
      25: ['Last Christmas', 'Rudolph the Red-Nosed Reindeer|rudolph', 'Feliz Navidad', 'Deck the Halls|deck the hall', 'Joy to the World', "Santa Claus Is Coming to Town|santa claus is comin to town", 'Let It Snow|let it snow let it snow let it snow', 'Jingle Bell Rock'],
      45: ['White Christmas', 'O Holy Night|oh holy night', 'O Come, All Ye Faithful|oh come all ye faithful|adeste fideles', 'The Twelve Days of Christmas|12 days of christmas', 'Frosty the Snowman', 'Winter Wonderland', 'Hark! The Herald Angels Sing|hark the herald', 'The First Noel|first nowell', 'The Little Drummer Boy|drummer boy', "Rockin' Around the Christmas Tree|rocking around the christmas tree", 'Away in a Manger'],
      70: ["Mary's Boy Child", "Do They Know It's Christmas|do they know its christmas time", 'Blue Christmas', 'Santa Baby', 'Driving Home for Christmas', 'Carol of the Bells', 'We Three Kings|we three kings of orient are', 'O Little Town of Bethlehem|oh little town of bethlehem', 'Sleigh Ride', 'O Christmas Tree|oh christmas tree|o tannenbaum', 'Happy Xmas (War Is Over)|happy xmas|war is over|happy christmas war is over|so this is christmas', 'Have Yourself a Merry Little Christmas', "It's the Most Wonderful Time of the Year|most wonderful time of the year", 'Fairytale of New York', 'Silver Bells', 'Wonderful Christmastime', 'I Saw Mommy Kissing Santa Claus', 'The Christmas Song|chestnuts roasting on an open fire'],
      100: ['In the Bleak Midwinter', 'Good King Wenceslas', 'The Holly and the Ivy', 'Ding Dong Merrily on High', 'God Rest Ye Merry, Gentlemen|god rest you merry gentlemen', 'Stop the Cavalry', "Once in Royal David's City", 'Coventry Carol', 'I Saw Three Ships', 'Do You Hear What I Hear', 'What Child Is This', 'Step into Christmas', 'It Came Upon the Midnight Clear|it came upon a midnight clear', 'Grandma Got Run Over by a Reindeer', 'Merry Christmas Everyone', 'Angels We Have Heard on High', 'Huron Carol', 'Up on the Housetop', 'Here We Come A-wassailing'],
    },
  },
  {
    id: 'food', prompt: 'Name a food people eat at Christmas', answers: {
      10: ['Cake|christmas cake|plum cake|fruit cake|fruitcake', 'Turkey|roast turkey', 'Cookies|biscuits|christmas cookies'],
      25: ['Gingerbread|gingerbread man', 'Christmas pudding|pudding|plum pudding', 'Candy cane|candy', 'Ham', 'Chocolate', 'Roast potatoes|potato|mashed potatoes'],
      45: ['Mince pie', 'Chicken|roast chicken', 'Brussels sprouts|sprouts', 'Stuffing', 'Gravy', 'Cranberry sauce|cranberry', 'Yule log|buche de noel', 'Pie|apple pie|pumpkin pie', 'Duck|roast duck', 'Goose|roast goose', 'Beef|roast beef|steak'],
      70: ['Panettone', 'Stollen', 'Chestnuts|roasted chestnuts|roast chestnuts', 'Parsnips', 'Pigs in blankets', 'Trifle', 'Tamales', 'Biryani', 'Appam', 'Fudge', 'Lamb', 'Salmon|smoked salmon', 'Cheese', 'Pork|roast pork', 'Carrots', 'Bread', 'Macaroni and cheese|mac and cheese', 'Shortbread', 'Nuts'],
      100: ['Kulkul|kuswar|kulkuls|kalkal', 'Rose cookies|achappam', 'Lebkuchen', 'Bebinca', 'Lutefisk', 'Pavlova', 'Pfeffernusse', 'Krumkake', 'Bibingka', 'Panforte', 'Vindaloo|vindalho', 'Kutia', 'Carp', 'Pierogi', 'Turron', 'Pandoro', 'Bread sauce', 'Red cabbage', 'Fondue'],
    },
  },
  {
    id: 'santa', prompt: 'Name something Santa wears or carries', answers: {
      10: ['Hat|red hat|santa hat|cap', 'Sack|bag|gift bag|toy bag', 'Red suit|suit|coat|jacket|red coat|red dress', 'Gifts|presents|toys'],
      25: ['Boots|black boots|shoes', 'Belt|black belt', 'Gloves|mittens'],
      45: ['List|naughty list|naughty or nice list|nice list', 'Glasses|spectacles', 'Bell', 'Trousers|pants|red pants', 'Buckle|belt buckle', 'Beard|white beard'],
      70: ['Coal', 'Reins', 'Socks', 'Candy cane|candy', 'Map', 'Fur trim|fur', 'Buttons', 'Letters|letter', 'Chocolate'],
      100: ['Pipe', 'Braces|suspenders', 'Lantern|lamp|torch', 'Cookies', 'Staff|walking stick|cane|stick', 'Pocket watch|watch', 'Compass', 'Whip', 'Quill|pen', 'Key|magic key', 'Scarf', 'Underwear|long johns'],
    },
  },
  {
    id: 'nativity', prompt: 'Name someone or something in a nativity scene', answers: {
      10: ['Jesus|baby jesus|christ|infant jesus|jesus christ', 'Mary|virgin mary|mother mary', 'Joseph|saint joseph|st joseph'],
      25: ['Wise men|three wise men|three kings|kings|magi|wise man', 'Shepherd', 'Star|star of bethlehem', 'Angel', 'Sheep|lamb', 'Manger|crib', 'Donkey'],
      45: ['Cow|ox|bull|oxen', 'Camel', 'Hay|straw', 'Stable|barn|shed|hut'],
      70: ['Gold', 'Myrrh', 'Frankincense', 'Gabriel|angel gabriel', 'Goat', 'Innkeeper', 'Gifts|presents', 'Grass', 'Crown'],
      100: ['Balthazar|balthasar', 'Melchior', 'Caspar|gaspar|casper', 'Drummer boy|little drummer boy', "Shepherd's crook|crook|staff", 'Swaddling clothes|swaddling cloth|blanket', 'Dog|sheepdog', 'Chicken|rooster|hen', 'Moss', 'Elephant', 'Bird|dove', 'Lantern|lamp', 'Well', 'Palm tree', 'Halo', 'Horse'],
    },
  },
  {
    id: 'snow', prompt: 'Name something people do in the snow', answers: {
      10: ['Snowball fight|throw snowballs|snowballs|snowball fighting', 'Build a snowman|snowman|make a snowman|making a snowman|building a snowman', 'Ski|skiing'],
      25: ['Sledding|sled|sledge|sledging|toboggan|tobogganing|sleigh ride', 'Ice skating|skating|skate|ice skate', 'Snowboarding|snowboard', 'Snow angels|make snow angels|snow angel'],
      45: ['Ice hockey|hockey', 'Walk|walking', 'Hiking|hike|trekking|trek', 'Build an igloo|igloo|make an igloo', 'Play|playing', 'Shovel snow|shovel|shovelling|shoveling|shoveling snow', 'Build a snow fort|snow fort|make a fort|fort', 'Slide|sliding|slip'],
      70: ['Snowmobiling|snowmobile', 'Snowshoeing|snowshoe', 'Ice fishing|fishing', 'Curling', 'Take photos|photos|photography|take pictures', 'Run|running', 'Camping|camp', 'Dog sledding|dog sled|mushing', 'Eat snow|eating snow', 'Drive|driving', 'Mountain climbing|climbing|mountaineering'],
      100: ['Bobsleigh|bobsled|bobsledding', 'Luge', 'Skeleton', 'Ice climbing', 'Biathlon', 'Ski jumping|ski jump', 'Ice sculpting|snow sculpting|ice sculpture|snow sculpture', 'Snow tubing|tubing', 'Heli-skiing|heli skiing|heliskiing', 'Skijoring', 'Snow volleyball', 'Hunting|hunt', 'Dance|dancing', 'Track animals|animal tracking', 'Snow kiting|snowkiting'],
    },
  },
  {
    id: 'colour', prompt: 'Name a colour you see at Christmas', answers: {
      10: ['Red', 'Green'],
      25: ['White', 'Gold|golden'],
      45: ['Silver', 'Blue'],
      70: ['Brown', 'Yellow', 'Purple|violet', 'Pink', 'Orange', 'Black'],
      100: ['Burgundy|maroon|wine red', 'Cream|ivory|beige', 'Teal|turquoise', 'Bronze|copper', 'Emerald|emerald green', 'Grey|gray', 'Crimson|scarlet', 'Rose gold', 'Champagne', 'Magenta'],
    },
  },
  {
    id: 'twelve', prompt: 'Name a gift from "The Twelve Days of Christmas"', answers: {
      10: ['A partridge in a pear tree|partridge', 'Five gold rings|gold rings|golden rings|five golden rings|rings'],
      25: ['Two turtle doves|turtle doves|doves', 'Three French hens|french hens|hens'],
      45: ['Four calling birds|calling birds|colly birds|four colly birds|birds', 'Seven swans a-swimming|swans|swans a swimming|seven swans', 'Twelve drummers drumming|drummers|drummers drumming'],
      70: ['Ten lords a-leaping|lords|lords a leaping|ten lords', 'Eight maids a-milking|maids|maids a milking|milkmaids', 'Nine ladies dancing|ladies dancing|ladies|dancing ladies'],
      100: ['Six geese a-laying|geese|geese a laying|six geese|goose', 'Eleven pipers piping|pipers|pipers piping'],
    },
  },
  {
    id: 'country', prompt: 'Name a country where it snows', answers: {
      10: ['Canada', 'Russia', 'United States|usa|us|america|united states of america', 'Switzerland'],
      25: ['Norway', 'Sweden', 'Finland', 'Iceland', 'Japan', 'United Kingdom|uk|england|scotland|wales|britain|great britain|northern ireland', 'Germany', 'India'],
      45: ['Austria', 'France', 'Italy', 'China', 'Denmark|greenland', 'Poland', 'Nepal', 'Ukraine'],
      70: ['New Zealand', 'South Korea|korea', 'North Korea', 'Turkey|turkiye', 'Chile', 'Argentina', 'Spain', 'Estonia', 'Latvia', 'Lithuania', 'Pakistan', 'Kazakhstan', 'Mongolia', 'Bhutan', 'Romania', 'Greece', 'Netherlands|holland', 'Belgium', 'Ireland', 'Australia', 'Afghanistan', 'Iran', 'Czechia|czech republic', 'Hungary', 'Slovakia', 'Croatia', 'Serbia', 'Belarus'],
      100: ['Morocco', 'Lesotho', 'South Africa', 'Lebanon', 'Algeria', 'Andorra', 'Liechtenstein', 'Georgia', 'Armenia', 'Azerbaijan', 'Israel', 'Saudi Arabia', 'Kyrgyzstan', 'Tajikistan', 'Uzbekistan', 'San Marino', 'Luxembourg', 'Bolivia', 'Peru', 'Slovenia', 'Bulgaria', 'North Macedonia|macedonia', 'Bosnia and Herzegovina|bosnia', 'Montenegro', 'Albania', 'Kosovo', 'Moldova', 'Mexico', 'Jordan', 'Syria', 'Iraq', 'Portugal', 'Ecuador', 'Tunisia', 'Taiwan', 'Monaco'],
    },
  },
  {
    id: 'stocking', prompt: 'Name something you find in a Christmas stocking', answers: {
      10: ['Chocolate', 'Candy|sweets|toffee', 'Toy'],
      25: ['Orange|tangerine|satsuma|clementine|mandarin', 'Candy cane', 'Coal', 'Socks', 'Gift|present'],
      45: ['Money|coins|chocolate coins|coin|cash', 'Nuts|walnut', 'Book', 'Teddy bear|teddy|soft toy|stuffed animal|plushie', 'Jewellery|jewelry|ring|necklace|bracelet', 'Cookies|biscuits'],
      70: ['Gloves|mittens', 'Playing cards|cards|card game', 'Toy car|car', 'Pen|pencil|crayons', 'Doll', 'Lip balm|lipstick|chapstick', 'Keyring|keychain', 'Perfume', 'Stickers', 'Toothbrush', 'Puzzle|jigsaw', 'Apple', 'Letter|note', 'Watch', 'Foot|feet'],
      100: ['Yo-yo|yoyo|yo yo', 'Spinning top|top', 'Marbles', 'Soap|bath bomb', 'Whistle', 'Harmonica', 'Bouncy ball|ball', "Torch|flashlight", "Rubik's cube|rubix cube", 'Nail polish', 'Gift card|voucher', 'Seeds', 'Dice', 'Mug', 'Batteries|battery', 'Candle', 'Phone', 'Hair clips|hair tie', 'Tea bags|tea'],
    },
  },
  {
    id: 'drink', prompt: 'Name a drink that warms you up in winter', answers: {
      10: ['Hot chocolate|cocoa|hot cocoa|chocolate', 'Coffee|hot coffee', 'Tea|hot tea|black tea'],
      25: ['Eggnog|egg nog', 'Mulled wine|gluhwein|hot wine|wine', 'Masala chai|chai', 'Latte'],
      45: ['Cider|hot cider|apple cider', 'Milk|hot milk|warm milk', 'Cappuccino', 'Green tea', 'Ginger tea', 'Espresso', 'Mocha', 'Soup|broth', 'Hot water|warm water|water'],
      70: ['Hot toddy|toddy', 'Whisky|whiskey', 'Lemon tea', 'Turmeric milk|haldi doodh|golden milk', 'Horlicks', 'Badam milk|almond milk', 'Rum', 'Brandy|cognac', 'Peppermint mocha', 'Gingerbread latte', 'Kahwa', 'Filter coffee', 'Herbal tea|chamomile tea|peppermint tea', 'Bournvita|boost|milo', 'Pumpkin spice latte'],
      100: ['Wassail', 'Salep|sahlep|sahlab', 'Glogg', 'Atole', 'Champurrado', 'Tom and Jerry', 'Irish coffee', 'Hot buttered rum', 'Matcha', 'Bovril', 'Sbiten', 'Butter tea|po cha', 'Yerba mate|mate', 'Sake|hot sake', 'Baileys|irish cream', 'Rasam', 'Chicory coffee', 'Port|sherry', 'Ovaltine', 'Vodka'],
    },
  },
  {
    id: 'wear', prompt: 'Name something you wear to keep warm', answers: {
      10: ['Sweater|jumper|pullover|christmas sweater', 'Jacket|coat|winter coat|overcoat|puffer jacket', 'Gloves'],
      25: ['Scarf|muffler', 'Socks|woollen socks|wool socks', 'Hat|beanie|woolly hat|cap|wool hat', 'Boots|snow boots'],
      45: ['Mittens', 'Hoodie|sweatshirt', 'Shawl', 'Earmuffs|ear muffs', 'Thermals|thermal underwear|long johns|thermal|thermal wear'],
      70: ['Blanket|snuggie', 'Leggings|tights', 'Vest|gilet|waistcoat', 'Cardigan', 'Poncho', 'Fleece', 'Slippers', 'Turtleneck|polo neck|roll neck', 'Leg warmers', 'Trousers|pants|jeans', 'Pyjamas|pajamas'],
      100: ['Balaclava|ski mask', 'Snood|neck warmer|neck gaiter', 'Parka|anorak', 'Onesie', 'Monkey cap', 'Cloak|cape', 'Mukluks', 'Ushanka', 'Pashmina', 'Dressing gown|robe|bathrobe', 'Fur coat|fur', 'Snowsuit|ski suit', 'Arm warmers', 'Bonnet', 'Duffle coat', 'Blazer'],
    },
  },
];

/** Ours, then the ones infra/scripts/gen-questions.ts wrote ahead of time. */
export const QUESTIONS: Question[] = [...WRITTEN, ...(bank as Question[])];

/** Case, accents, punctuation, plurals and a leading "the" do not matter. */
export const normalise = (text: string) => text
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()
  .replace(/^(the|a|an|some) (?=.)/, '')
  .split(' ').map((word) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word)).join(' ');

/** Number of single-letter slips between two words. */
function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** Finds `text` in the question's list, forgiving small typing slips in longer words. */
export function match(question: Question, text: string): Answer | undefined {
  const typed = normalise(text);
  if (!typed) return undefined;
  const allowed = typed.length >= 9 ? 2 : typed.length >= 5 ? 1 : 0;
  let best: Answer | undefined;
  let fewest = allowed + 1;
  for (const points of TIERS) {
    for (const entry of question.answers[points]) {
      const spellings = entry.split('|');
      for (const spelling of spellings) {
        const count = slips(typed, normalise(spelling));
        if (count < fewest) [best, fewest] = [{ name: spellings[0], points }, count];
      }
    }
  }
  return best;
}

/** Every question, shuffled. The same seed always gives the same order. */
function shuffled(seed: number): Question[] {
  const deck = [...QUESTIONS];
  let state = seed >>> 0;
  const random = () => { // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Seven questions for a free climb or a party. */
export const pick = (seed: number): Question[] => shuffled(seed).slice(0, ROUNDS);

/** Today's climb, counted from 1 December 2026 on the player's own calendar. */
export const climbNumber = (day = new Date()) =>
  Math.round((Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) - Date.UTC(2026, 10, 30)) / 86_400_000);

/** The day's seven questions, the same for everyone. No question comes back until the whole bank has been used. */
export function daily(climb: number): Question[] {
  const days = Math.floor(QUESTIONS.length / ROUNDS);
  const [cycle, day] = [Math.floor(climb / days), ((climb % days) + days) % days];
  return shuffled(cycle * 7919 + 2026).slice(day * ROUNDS, (day + 1) * ROUNDS);
}

/** What is wrong with a question; empty when it is fit to play. */
export function faults(question: Question): string[] {
  const found: string[] = [];
  if (!/^[a-z]+$/.test(question.id)) found.push('bad id');
  if (!/^Name .{5,70}$/.test(question.prompt)) found.push('bad prompt');
  const seen = new Set<string>();
  for (const points of TIERS) {
    const entries = question.answers[points] ?? [];
    if (!entries.length) found.push(`no answers worth ${points}`);
    for (const entry of entries) {
      const [name] = entry.split('|');
      if (name.length > 40) found.push(`too long: ${name}`);
      for (const spelling of new Set(entry.split('|').map(normalise))) {
        if (!spelling || seen.has(spelling)) found.push(`empty or listed twice: "${spelling}"`);
        seen.add(spelling);
        if (match(question, spelling)?.name !== name) found.push(`does not find itself: ${spelling}`);
      }
    }
  }
  return found;
}
