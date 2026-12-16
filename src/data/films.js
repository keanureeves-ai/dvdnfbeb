// Film data for the gallery. Notes and loglines are original fan-written copy.
// `wiki` is the English Wikipedia article title, used only by scripts/fetch-posters.mjs
// to look up the poster image URL.
// `fx` picks the particle effect that blooms around the card.

export const ERAS = [
  { id: 'golden', name: 'Golden Age', range: '1937–1942' },
  { id: 'silver', name: 'Silver Age', range: '1950–1967' },
  { id: 'renaissance', name: 'Renaissance', range: '1989–1999' },
  { id: 'pixar', name: 'Pixar', range: '1995–2017' },
  { id: 'revival', name: 'Revival', range: '2010–2021' },
];

export const FILMS = [
  {
    id: 'snow-white', title: 'Snow White and the Seven Dwarfs', short: 'Snow White', year: 1937, era: 'golden',
    directors: 'David Hand (supervising)', wiki: 'Snow White and the Seven Dwarfs (1937 film)',
    place: 'the Dwarfs’ Cottage', fx: 'sparkle', palette: ['#FFD45E', '#E0334D', '#3D5BD1'],
    logline: 'The first feature-length cel-animated film: a princess, seven miners, and a mirror that never stops talking.',
    note: 'Seven roommates, one tiny cottage. Someone keeps leaving pickaxes by the door. Avoid strangers selling fruit!',
  },
  {
    id: 'pinocchio', title: 'Pinocchio', year: 1940, era: 'golden',
    directors: 'Ben Sharpsteen & Hamilton Luske', wiki: 'Pinocchio (1940 film)',
    place: 'Geppetto’s Workshop', fx: 'stars', palette: ['#FFE9A8', '#4A6BFF', '#F0653A'],
    logline: 'A woodcarver wishes on a star, a puppet wakes up, and a cricket gets hired as his conscience.',
    note: 'Made a wish on a star last night. This morning the puppet was asking questions. So many questions.',
  },
  {
    id: 'fantasia', title: 'Fantasia', year: 1940, era: 'golden',
    directors: 'Ben Sharpsteen (production supervisor)', wiki: 'Fantasia (1940 film)',
    place: 'the Sorcerer’s Tower', fx: 'stars', palette: ['#7B5BFF', '#22C8FF', '#FFE070'],
    logline: 'Eight pieces of classical music, conducted into pure animation.',
    note: 'Borrowed the master’s hat for one little chore. The brooms got carried away. Please don’t tell him.',
  },
  {
    id: 'dumbo', title: 'Dumbo', year: 1941, era: 'golden',
    directors: 'Ben Sharpsteen', wiki: 'Dumbo',
    place: 'the Big Top', fx: 'confetti', palette: ['#FF6B8A', '#7FC8FF', '#FFD45E'],
    logline: 'A baby elephant teased for his enormous ears finds out they are the best thing about him.',
    note: 'The circus is in town and the smallest elephant has the biggest ears. Rumor says he can fly.',
  },
  {
    id: 'bambi', title: 'Bambi', year: 1942, era: 'golden',
    directors: 'David Hand (supervising)', wiki: 'Bambi',
    place: 'the Forest Meadow', fx: 'leaves', palette: ['#F0A24E', '#8DB050', '#F5E6C8'],
    logline: 'A young deer grows up through the seasons of the forest.',
    note: 'Spring came early this year. Met a rabbit who talks too much and a skunk who is honestly lovely.',
  },
  {
    id: 'cinderella', title: 'Cinderella', year: 1950, era: 'silver',
    directors: 'Clyde Geronimi, Hamilton Luske & Wilfred Jackson', wiki: 'Cinderella (1950 film)',
    place: 'the Royal Ball', fx: 'sparkle', palette: ['#9CC9FF', '#E6F1FF', '#C8B6FF'],
    logline: 'A kind-hearted young woman, a fairy godmother, and a deadline at midnight.',
    note: 'Lovely evening, lovely prince. Had to leave in a hurry because of the curfew. Lost a shoe. Long story.',
  },
  {
    id: 'peter-pan', title: 'Peter Pan', year: 1953, era: 'silver',
    directors: 'Clyde Geronimi, Hamilton Luske & Wilfred Jackson', wiki: 'Peter Pan (1953 film)',
    place: 'Neverland', fx: 'pixie', palette: ['#FFE27A', '#3BC47E', '#5B7BFF'],
    logline: 'Three siblings fly off to Neverland with a boy who refuses to grow up.',
    note: 'Took a left at the second star. Pirates, mermaids, a crocodile that ticks. Not planning on growing up.',
  },
  {
    id: 'sleeping-beauty', title: 'Sleeping Beauty', year: 1959, era: 'silver',
    directors: 'Clyde Geronimi (supervising)', wiki: 'Sleeping Beauty (1959 film)',
    place: 'King Stefan’s Castle', fx: 'sparkle', palette: ['#FF8FC8', '#7FA8FF', '#A05BFF'],
    logline: 'A princess cursed at birth, three bickering fairies, and a villain who turns into a dragon.',
    note: 'The fairies can’t agree on the dress. Pink! Blue! Pink! Also, do NOT touch any spinning wheels.',
  },
  {
    id: 'jungle-book', title: 'The Jungle Book', year: 1967, era: 'silver',
    directors: 'Wolfgang Reitherman', wiki: 'The Jungle Book (1967 film)',
    place: 'the Jungle', fx: 'leaves', palette: ['#5CD67A', '#F2A33A', '#2E7D5B'],
    logline: 'A boy raised by wolves travels the jungle with a strict panther and a very relaxed bear.',
    note: 'Spent the whole day floating down the river with a bear. A tiger asked about me. Ignore him.',
  },
  {
    id: 'little-mermaid', title: 'The Little Mermaid', year: 1989, era: 'renaissance',
    directors: 'Ron Clements & John Musker', wiki: 'The Little Mermaid (1989 film)',
    place: 'Atlantica', fx: 'bubbles', palette: ['#2FD3C6', '#FF5A6E', '#7B5CFF'],
    logline: 'A mermaid princess trades her voice for a chance at life on land. The film that started the Disney Renaissance.',
    note: 'Collected forty-two forks this week. Trading my voice for legs seemed like a good deal at the time.',
  },
  {
    id: 'beauty-beast', title: 'Beauty and the Beast', year: 1991, era: 'renaissance',
    directors: 'Gary Trousdale & Kirk Wise', wiki: 'Beauty and the Beast (1991 film)',
    place: 'the Enchanted Castle', fx: 'petals', palette: ['#FFC94A', '#E3266B', '#6C3FD1'],
    logline: 'A bookish young woman, a cursed prince, and a rose running out of time. The first animated feature nominated for Best Picture.',
    note: 'The library here is enormous. The host has a temper, but the candlestick is charming. Home before the last petal falls.',
  },
  {
    id: 'aladdin', title: 'Aladdin', year: 1992, era: 'renaissance',
    directors: 'Ron Clements & John Musker', wiki: 'Aladdin (1992 Disney film)',
    place: 'Agrabah', fx: 'sand', palette: ['#8B4FFF', '#FFB938', '#21C1D6'],
    logline: 'A street kid, a magic lamp, and a genie who can do just about anything.',
    note: 'Rode a flying carpet over the desert tonight. My new friend grants wishes. Three, max. There are rules.',
  },
  {
    id: 'lion-king', title: 'The Lion King', year: 1994, era: 'renaissance',
    directors: 'Roger Allers & Rob Minkoff', wiki: 'The Lion King',
    place: 'Pride Rock', fx: 'embers', palette: ['#FF9A2E', '#FF4E3A', '#FFE07A'],
    logline: 'A young lion prince runs from his past, then comes home to claim his place.',
    note: 'Sunrise here is unreal. Learned a new philosophy from a meerkat and a warthog: no worries, apparently.',
  },
  {
    id: 'pocahontas', title: 'Pocahontas', year: 1995, era: 'renaissance',
    directors: 'Mike Gabriel & Eric Goldberg', wiki: 'Pocahontas (1995 film)',
    place: 'the Riverbend', fx: 'leaves', palette: ['#F2994A', '#56CCF2', '#B26BFF'],
    logline: 'A free-spirited young woman caught between her people and the English settlers.',
    note: 'Strangers arrived on a very big ship. My raccoon has already stolen one of their biscuits.',
  },
  {
    id: 'toy-story', title: 'Toy Story', year: 1995, era: 'pixar',
    directors: 'John Lasseter', wiki: 'Toy Story',
    place: 'Andy’s Room', fx: 'stars', palette: ['#3FA9F5', '#FFD23F', '#E63946'],
    logline: 'The first fully computer-animated feature: a cowboy doll, a space ranger, and a rivalry that turns into friendship.',
    note: 'A new guy showed up on the bed. Claims he’s a space ranger. Woody is not thrilled. Clouds on the wallpaper, as usual.',
  },
  {
    id: 'mulan', title: 'Mulan', year: 1998, era: 'renaissance',
    directors: 'Tony Bancroft & Barry Cook', wiki: 'Mulan (1998 film)',
    place: 'the Imperial City', fx: 'petals', palette: ['#FF6F91', '#FFC75F', '#E0324F'],
    logline: 'A young woman disguises herself as a soldier to take her father’s place in the army.',
    note: 'Signed up in my father’s place. The haircut was dramatic. The tiny dragon assigned to me never stops talking.',
  },
  {
    id: 'tarzan', title: 'Tarzan', year: 1999, era: 'renaissance',
    directors: 'Kevin Lima & Chris Buck', wiki: 'Tarzan (1999 film)',
    place: 'the Treehouse', fx: 'leaves', palette: ['#7ED957', '#3FAE5A', '#FFD166'],
    logline: 'Raised by gorillas, a young man meets other humans for the very first time.',
    note: 'Learned to surf down tree branches. The family is mostly gorillas. The visitors brought a teapot.',
  },
  {
    id: 'finding-nemo', title: 'Finding Nemo', year: 2003, era: 'pixar',
    directors: 'Andrew Stanton', wiki: 'Finding Nemo',
    place: '42 Wallaby Way, Sydney', fx: 'bubbles', palette: ['#FF7A1A', '#1EC8FF', '#2F6BFF'],
    logline: 'An overprotective clownfish crosses the ocean to find his son.',
    note: 'Crossed the whole ocean. Rode a current with some very chill turtles. A forgetful friend kept me company.',
  },
  {
    id: 'up', title: 'Up', year: 2009, era: 'pixar',
    directors: 'Pete Docter', wiki: 'Up (2009 film)',
    place: 'Paradise Falls', fx: 'balloons', palette: ['#FF5D73', '#FFD23F', '#3EC1F3', '#7BE07B', '#B57BFF'],
    logline: 'A widower ties thousands of balloons to his house and floats off to keep a promise.',
    note: 'Tied a few thousand balloons to the house and left. A Wilderness Explorer stowed away on the porch. Weather: excellent.',
  },
  {
    id: 'tangled', title: 'Tangled', year: 2010, era: 'revival',
    directors: 'Nathan Greno & Byron Howard', wiki: 'Tangled',
    place: 'the Kingdom of Corona', fx: 'lanterns', palette: ['#FFB347', '#B266FF', '#FFE29A'],
    logline: 'A princess with seventy feet of magic hair leaves her tower to see the floating lights.',
    note: 'First time out of the tower in eighteen years. The lanterns were even better up close. I carry a frying pan now.',
  },
  {
    id: 'frozen', title: 'Frozen', year: 2013, era: 'revival',
    directors: 'Chris Buck & Jennifer Lee', wiki: 'Frozen (2013 film)',
    place: 'Arendelle', fx: 'snow', palette: ['#9FE6FF', '#E9F7FF', '#6B8CFF'],
    logline: 'When a queen’s icy powers trap her kingdom in endless winter, her sister sets out to bring her home.',
    note: 'The weather has been unpredictable. Summer turned to winter overnight. Met a snowman who loves warm hugs.',
  },
  {
    id: 'inside-out', title: 'Inside Out', year: 2015, era: 'pixar',
    directors: 'Pete Docter', wiki: 'Inside Out (2015 film)',
    place: 'Headquarters', fx: 'orbs', palette: ['#FFD93D', '#4D96FF', '#FF5D5D', '#6BCB77', '#B57BFF'],
    logline: 'Inside an eleven-year-old’s mind, five emotions try to steer her through a big move.',
    note: 'Busy day at the console. Joy drove, mostly. Sadness touched a memory she wasn’t supposed to.',
  },
  {
    id: 'zootopia', title: 'Zootopia', year: 2016, era: 'revival',
    directors: 'Byron Howard & Rich Moore', wiki: 'Zootopia',
    place: 'Zootopia', fx: 'orbs', palette: ['#2EC4B6', '#FF9F1C', '#7B61FF'],
    logline: 'A rookie bunny cop and a con-artist fox team up to crack a case in a city of animals.',
    note: 'Big city, small apartment. First day on the force and they gave me parking duty. Met a fox. Suspicious.',
  },
  {
    id: 'moana', title: 'Moana', year: 2016, era: 'revival',
    directors: 'Ron Clements & John Musker', wiki: 'Moana (2016 film)',
    place: 'Motunui', fx: 'bubbles', palette: ['#00C2C7', '#FF6B4A', '#3E6BFF'],
    logline: 'A chief’s daughter sails beyond the reef to return the heart of Te Fiti.',
    note: 'The ocean picked me, apparently. Sailing past the reef with a demigod and a chicken. Send snacks.',
  },
  {
    id: 'coco', title: 'Coco', year: 2017, era: 'pixar',
    directors: 'Lee Unkrich', wiki: 'Coco (2017 film)',
    place: 'the Land of the Dead', fx: 'petals', palette: ['#FF9F1C', '#FF3D8B', '#8E44FF'],
    logline: 'An aspiring musician crosses into the Land of the Dead to uncover his family’s history.',
    note: 'Followed a bridge of marigold petals and ended up somewhere unexpected. Everyone here is a skeleton. Great music.',
  },
  {
    id: 'encanto', title: 'Encanto', year: 2021, era: 'revival',
    directors: 'Jared Bush & Byron Howard', wiki: 'Encanto (film)',
    place: 'the Casita', fx: 'butterflies', palette: ['#FFC300', '#FF5DA2', '#2EB872'],
    logline: 'In a magical house in the mountains of Colombia, the one Madrigal without a gift may be the one who saves the family.',
    note: 'The house here dances. My sister lifts donkeys. My tía controls the weather. I’m the only one without a gift. Or am I?',
  },
];

// Approximate US first-class letter rate, for the stamp on each postcard.
export function stampValue(year) {
  const table = [
    [1932, 3], [1958, 4], [1963, 5], [1968, 6], [1988, 25], [1991, 29], [1995, 32],
    [1999, 33], [2002, 37], [2009, 44], [2012, 45], [2013, 46], [2014, 49], [2016, 47],
    [2017, 49], [2019, 55], [2021, 58],
  ];
  let v = 3;
  for (const [y, c] of table) if (year >= y) v = c;
  return `${v}¢`;
}
