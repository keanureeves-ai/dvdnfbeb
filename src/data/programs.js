// "Programs": what Disney runs today, described in our own words, each with a link to
// Disney's own website. This fan site never signs anyone up for anything.

export const PROGRAM_GROUPS = [
  {
    id: 'visit',
    name: 'Watch and visit',
    items: [
      {
        name: 'Disney Parks and Resorts',
        since: 1955,
        text: 'Twelve theme parks in six resorts. Tokyo Disney Resort is owned and run by the Oriental Land Company under a licence from Disney. A seventh resort, on Yas Island in Abu Dhabi, was announced in 2025.',
        who: 'Everyone',
        links: [
          { label: 'Disneyland Resort, California', url: 'https://disneyland.disney.go.com/' },
          { label: 'Walt Disney World, Florida', url: 'https://disneyworld.disney.go.com/' },
          { label: 'Disneyland Paris', url: 'https://www.disneylandparis.com/' },
          { label: 'Tokyo Disney Resort', url: 'https://www.tokyodisneyresort.jp/' },
          { label: 'Hong Kong Disneyland', url: 'https://www.hongkongdisneyland.com/' },
          { label: 'Shanghai Disney Resort', url: 'https://www.shanghaidisneyresort.com/' },
        ],
        wide: true,
      },
      {
        name: 'Disney+',
        since: 2019,
        text: 'Disney’s streaming service, with films and series from Disney, Pixar, Marvel, Star Wars and National Geographic.',
        who: 'Subscribers, in most countries',
        links: [{ label: 'disneyplus.com', url: 'https://www.disneyplus.com/' }],
      },
      {
        name: 'Disney Cruise Line',
        since: 1998,
        text: 'Cruises with Disney shows, characters and food, and two Disney island stops in The Bahamas.',
        who: 'Families and adults',
        links: [{ label: 'disneycruise.disney.go.com', url: 'https://disneycruise.disney.go.com/' }],
      },
      {
        name: 'D23',
        since: 2009,
        text: 'The official Disney fan club, with members’ events, a magazine, and the big D23 fan event in Anaheim.',
        who: 'Fans',
        links: [{ label: 'd23.com', url: 'https://d23.com/' }],
      },
    ],
  },
  {
    id: 'learn',
    name: 'Learn and work',
    items: [
      {
        name: 'Disney College Program',
        since: 1981,
        text: 'Paid programmes at Walt Disney World and Disneyland, where students and recent graduates work in the parks for a season or two.',
        who: 'Students and recent graduates',
        links: [{ label: 'disneycollegeprogram.com', url: 'https://disneycollegeprogram.com/' }],
      },
      {
        name: 'Disney Careers',
        text: 'Jobs across the company, from animation and engineering to the parks and ships.',
        who: 'Job seekers',
        links: [{ label: 'jobs.disneycareers.com', url: 'https://jobs.disneycareers.com/' }],
      },
      {
        name: 'Disney Institute',
        since: 1986,
        text: 'Courses and talks for other businesses about Disney’s approach to leadership, service and culture.',
        who: 'Businesses and their teams',
        links: [{ label: 'disneyinstitute.com', url: 'https://www.disneyinstitute.com/' }],
      },
      {
        name: 'Disney Aspire',
        since: 2018,
        text: 'An education programme that pays tuition up front for eligible hourly employees in the United States.',
        who: 'Disney employees',
        links: [{ label: 'thewaltdisneycompany.com', url: 'https://thewaltdisneycompany.com/' }],
      },
      {
        name: 'Imaginations',
        since: 1991,
        text: 'A design competition run by Walt Disney Imagineering, where university students imagine new places and experiences.',
        who: 'University students',
        links: [{ label: 'thewaltdisneycompany.com', url: 'https://thewaltdisneycompany.com/' }],
      },
    ],
  },
  {
    id: 'give',
    name: 'Give back',
    items: [
      {
        name: 'Make-A-Wish',
        since: 1980,
        text: 'Disney has worked with Make-A-Wish since the charity began, and has helped grant more than 150,000 wishes for children with critical illnesses.',
        who: 'Children with critical illnesses, and their families',
        links: [{ label: 'wish.org', url: 'https://wish.org/' }],
      },
      {
        name: 'Disney Conservation Fund',
        since: 1995,
        text: 'Grants for groups that protect wildlife and wild places around the world.',
        who: 'Conservation organisations',
        links: [{ label: 'thewaltdisneycompany.com', url: 'https://thewaltdisneycompany.com/' }],
      },
      {
        name: 'Disney VoluntEARS',
        since: 1983,
        text: 'Disney employees and cast members volunteering in their own communities.',
        who: 'Disney employees',
        links: [{ label: 'thewaltdisneycompany.com', url: 'https://thewaltdisneycompany.com/' }],
      },
      {
        name: 'Disney Dreamers Academy',
        since: 2008,
        text: 'A yearly mentoring event at Walt Disney World for high-school students from across the United States.',
        who: 'US high-school students',
        links: [{ label: 'thewaltdisneycompany.com', url: 'https://thewaltdisneycompany.com/' }],
      },
    ],
  },
  {
    id: 'remember',
    name: 'Remember',
    items: [
      {
        name: 'Walt Disney Archives',
        since: 1970,
        text: 'The company’s own archive in Burbank, started by Dave Smith. It looks after scripts, artwork, costumes, props and Walt’s offices.',
        who: 'Researchers and fans',
        links: [{ label: 'd23.com/walt-disney-archives', url: 'https://d23.com/walt-disney-archives/' }],
      },
      {
        name: 'The Walt Disney Family Museum',
        since: 2009,
        text: 'A museum about Walt’s life in the Presidio of San Francisco, founded by his family. It is independent of the company.',
        who: 'Everyone',
        links: [{ label: 'waltdisney.org', url: 'https://www.waltdisney.org/' }],
      },
    ],
  },
];
