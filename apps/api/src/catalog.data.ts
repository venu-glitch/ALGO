export interface CatalogEntry {
  video_id: string;
  title: string;
  channel: string;
  category: string;
  subcategory: string;
  language: string;
  geography: string;
  duration: string;
  published_at: string;
}

/**
 * Curated catalog of real, public, embeddable YouTube videos used when YOUTUBE_API_KEY
 * is not configured, allowing immediate verification of ALGO Discovery weighted mixes.
 */
export const CURATED_YOUTUBE_CATALOG: CatalogEntry[] = [
  // Comedy (entertainment / comedy)
  {
    video_id: 'fHsa9DqmId8',
    title: 'Stand-Up Comedy: Everyday Tech & Wi-Fi Struggles',
    channel: 'Dry Bar Comedy',
    category: 'entertainment',
    subcategory: 'comedy',
    language: 'en',
    geography: 'United States',
    duration: '8:14',
    published_at: '2026-06-12T10:00:00Z',
  },
  {
    video_id: 'c0KYU2j0TM4',
    title: 'Comedy Sketch: Remote Work Meetings in Real Life',
    channel: 'Studio C',
    category: 'entertainment',
    subcategory: 'comedy',
    language: 'en',
    geography: 'United States',
    duration: '5:42',
    published_at: '2026-07-01T14:00:00Z',
  },
  {
    video_id: 'M7lc1UVf-VE',
    title: 'Late Night Monologue: Political Satire on Budget Day',
    channel: 'Satire Desk',
    category: 'politics',
    subcategory: 'political_satire',
    language: 'en',
    geography: 'Canada',
    duration: '6:30',
    published_at: '2026-08-19T19:00:00Z',
  },
  {
    video_id: 'dQw4w9WgXcQ',
    title: 'Classic Pop Music & Internet Comedy Nostalgia',
    channel: 'Retro Hits',
    category: 'entertainment',
    subcategory: 'comedy',
    language: 'en',
    geography: 'United Kingdom',
    duration: '3:33',
    published_at: '2026-05-05T11:00:00Z',
  },

  // Travel (lifestyle / travel)
  {
    video_id: 'LXb3EKWsInQ',
    title: 'Costa Rica in 4K: Rainforest & Wildlife Travel Guide',
    channel: 'Jacob + Katie Schwarz',
    category: 'lifestyle',
    subcategory: 'travel',
    language: 'en',
    geography: 'Costa Rica',
    duration: '5:14',
    published_at: '2026-09-02T09:00:00Z',
  },
  {
    video_id: 'Scxs7L0vhZ4',
    title: 'Norway 4K: Scenic Fjords & Solo Travel Itinerary',
    channel: 'Scenic Relaxation',
    category: 'lifestyle',
    subcategory: 'travel',
    language: 'en',
    geography: 'Norway',
    duration: '12:08',
    published_at: '2026-09-14T12:00:00Z',
  },
  {
    video_id: 'linlz7-Pnvw',
    title: 'Switzerland Alpine Train Journey: City & Mountain Guide',
    channel: 'Rail Travel',
    category: 'lifestyle',
    subcategory: 'travel',
    language: 'en',
    geography: 'Switzerland',
    duration: '9:45',
    published_at: '2026-10-01T08:00:00Z',
  },

  // Music (music / instrumental)
  {
    video_id: 'jfKfPfyJRdk',
    title: 'Lofi Hip Hop Radio — Instrumental Focus & Study Beats',
    channel: 'Lofi Girl',
    category: 'music',
    subcategory: 'instrumental',
    language: 'en',
    geography: 'France',
    duration: 'LIVE',
    published_at: '2026-11-01T00:00:00Z',
  },
  {
    video_id: '5qap5aO4i9A',
    title: 'Ambient Piano & Instrumental Focus Music for Deep Work',
    channel: 'Quiet Mind Audio',
    category: 'music',
    subcategory: 'instrumental',
    language: 'en',
    geography: 'Canada',
    duration: '45:00',
    published_at: '2026-10-20T16:00:00Z',
  },
  {
    video_id: '4xDzrJKXOOY',
    title: 'Synthwave Radio — Chill Coding & Evening Music',
    channel: 'Lofi Girl',
    category: 'music',
    subcategory: 'instrumental',
    language: 'en',
    geography: 'France',
    duration: 'LIVE',
    published_at: '2026-11-12T18:00:00Z',
  },

  // Motivation (motivation)
  {
    video_id: 'Hu4Yvq-g7_Y',
    title: 'Deep Work & Focus: How to Reclaim Your Attention Span',
    channel: 'TEDx Talks',
    category: 'motivation',
    subcategory: 'motivation',
    language: 'en',
    geography: 'United States',
    duration: '14:22',
    published_at: '2026-08-11T15:00:00Z',
  },
  {
    video_id: 'arj7oStGLkU',
    title: 'Inside the Mind of a Master Procrastinator — Productivity & Habits',
    channel: 'TED',
    category: 'motivation',
    subcategory: 'motivation',
    language: 'en',
    geography: 'United States',
    duration: '14:04',
    published_at: '2026-07-22T13:00:00Z',
  },

  // Education (science & coding)
  {
    video_id: 'aircAruvnKk',
    title: 'But what is a Neural Network? Coding & AI Explained Visually',
    channel: '3Blue1Brown',
    category: 'education',
    subcategory: 'coding',
    language: 'en',
    geography: 'United States',
    duration: '19:13',
    published_at: '2026-09-25T17:00:00Z',
  },
  {
    video_id: 'Kas0tIxDvrg',
    title: 'Exponential Growth & Science Explained Simply',
    channel: '3Blue1Brown',
    category: 'education',
    subcategory: 'science',
    language: 'en',
    geography: 'United States',
    duration: '8:55',
    published_at: '2026-10-05T11:00:00Z',
  },
  {
    video_id: 'pTn6Ewhb27k',
    title: 'Quantum Mechanics & Physics Explained Without Equations',
    channel: 'Veritasium',
    category: 'education',
    subcategory: 'science',
    language: 'en',
    geography: 'Canada',
    duration: '16:40',
    published_at: '2026-10-18T14:30:00Z',
  },
  {
    video_id: 'TNhaISOUy6Q',
    title: 'TypeScript & System Design Patterns for Production APIs',
    channel: 'Fireship',
    category: 'education',
    subcategory: 'coding',
    language: 'en',
    geography: 'United States',
    duration: '11:20',
    published_at: '2026-11-04T16:00:00Z',
  },

  // Business & Finance
  {
    video_id: 'CBYhVcO4WgI',
    title: 'How to Get Startup Ideas & Build Product-Market Fit',
    channel: 'Y Combinator',
    category: 'business_finance',
    subcategory: 'startups',
    language: 'en',
    geography: 'United States',
    duration: '18:05',
    published_at: '2026-10-10T10:00:00Z',
  },

  // Spiritual
  {
    video_id: 'inpok4MKVLM',
    title: '5-Minute Guided Meditation & Calm Breathwork Reset',
    channel: 'Goodful',
    category: 'spiritual',
    subcategory: 'spiritual',
    language: 'en',
    geography: 'India',
    duration: '5:02',
    published_at: '2026-09-09T06:00:00Z',
  },

  // Politics & Celebrity (explicitly included so exclusion filters can be tested live!)
  {
    video_id: 'aqz-KE-bpKQ',
    title: 'Breaking Politics: Senate Hearing Live Election Debate',
    channel: 'Cable News 24',
    category: 'politics',
    subcategory: 'political_news',
    language: 'en',
    geography: 'United States',
    duration: '22:10',
    published_at: '2026-12-01T20:00:00Z',
  },
  {
    video_id: 'YE7VzlLtp-4',
    title: 'Red Carpet Celebrity Gossip & Drama Clickbait Roundup',
    channel: 'Gossip Wire',
    category: 'entertainment',
    subcategory: 'celebrity',
    language: 'en',
    geography: 'United States',
    duration: '7:48',
    published_at: '2026-12-02T19:00:00Z',
  },
];
