import { describe, expect, it } from 'vitest';
import { buildStandaloneStarterProfiles } from './starter-profiles';
import { buildQueriesForProfile, parseYouTubeSearchHtml } from './youtube-live-fetcher';

describe('youtube-live-fetcher (Netflix-style Genre x Language x Region)', () => {
  it('builds distinct multi-genre + language + region queries when profile changes', () => {
    const base = buildStandaloneStarterProfiles()[0];
    const teluguRomcom = {
      ...base,
      name: 'Rom-Coms',
      languages: ['Telugu'],
      geography: ['Hyderabad'],
      include_rules: {
        ...base.include_rules,
        subcategories: ['romcoms', 'sitcoms', 'comedy'],
        keywords: ['romcom', 'sitcom'],
      },
    };

    const queries = buildQueriesForProfile(teluguRomcom);
    expect(queries.length).toBeGreaterThanOrEqual(2);
    expect(queries[0]).toContain('Telugu');
    expect(queries[0]).toContain('Hyderabad');
    expect(queries[0]).toContain('romcoms');
  });

  it('parses ytInitialData videoRenderer entries and deduplicates videoIds', () => {
    const fakePayload = {
      contents: {
        twoColumnSearchResultsRenderer: {
          primaryContents: {
            sectionListRenderer: {
              contents: [
                {
                  itemSectionRenderer: {
                    contents: [
                      {
                        videoRenderer: {
                          videoId: 'abc123XYZ',
                          title: { runs: [{ text: 'Best Telugu Rom-Com Short Film' }] },
                          ownerText: { runs: [{ text: 'Hyderabad Films' }] },
                          lengthText: { simpleText: '14:22' },
                          publishedTimeText: { simpleText: '2 weeks ago' },
                          thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/abc123XYZ/hqdefault.jpg' }] },
                        },
                      },
                      {
                        videoRenderer: {
                          videoId: 'abc123XYZ',
                          title: { runs: [{ text: 'Duplicate Entry' }] },
                        },
                      },
                      {
                        videoRenderer: {
                          videoId: 'def456UVW',
                          title: { simpleText: 'Standup Comedy Special' },
                          longBylineText: { runs: [{ text: 'Laugh Club' }] },
                          lengthText: { simpleText: '10:05' },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    };

    const html = `<html><script>var ytInitialData = ${JSON.stringify(fakePayload)};</script></html>`;
    const items = parseYouTubeSearchHtml(html, 10);
    expect(items).toHaveLength(2);
    expect(items[0].videoId).toBe('abc123XYZ');
    expect(items[0].channel).toBe('Hyderabad Films');
    expect(items[1].videoId).toBe('def456UVW');
    expect(items[1].duration).toBe('10:05');
  });

  it('includes Child-Safe age starter profiles and steers queries toward age-appropriate content', () => {
    const profiles = buildStandaloneStarterProfiles();
    const kids47 = profiles.find((p) => p.profile_id === 'standalone_kids_4_7');
    const kids812 = profiles.find((p) => p.profile_id === 'standalone_kids_8_12');
    const teen = profiles.find((p) => p.profile_id === 'standalone_teen_13_16');

    expect(kids47?.child_safe_age).toBe('kids_4_7');
    expect(kids47?.block_ai_content).toBe(true);
    expect(kids812?.child_safe_age).toBe('kids_8_12');
    expect(teen?.child_safe_age).toBe('teen_13_16');

    const kidsQueries = buildQueriesForProfile(kids47!);
    expect(kidsQueries[0].toLowerCase()).toContain('for kids');
  });

  it('fails open safely on malformed ytInitialData, missing fields, and invalid videoIds', () => {
    // Malformed / truncated JSON
    expect(parseYouTubeSearchHtml('<script>var ytInitialData = {broken json;</script>')).toEqual([]);
    // Missing closing script marker
    expect(parseYouTubeSearchHtml('<script>var ytInitialData = {"a":1}')).toEqual([]);
    // Missing title, missing channel, invalid thumbnail protocol, and invalid videoId
    const partialPayload = {
      items: [
        { videoRenderer: { videoId: 'bad id!', title: { simpleText: 'Should be skipped' } } },
        { videoRenderer: { videoId: 'noTitle123', ownerText: { runs: [{ text: 'No Title Ch' }] } } },
        {
          videoRenderer: {
            videoId: 'validId1234',
            title: { simpleText: 'Valid Title Without Channel Or Thumb' },
            thumbnail: { thumbnails: [{ url: 'javascript:alert(1)' }] },
          },
        },
      ],
    };
    const parsed = parseYouTubeSearchHtml(
      `<script>var ytInitialData = ${JSON.stringify(partialPayload)};</script>`,
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].videoId).toBe('validId1234');
    expect(parsed[0].channel).toBe('YouTube Creator');
    expect(parsed[0].thumbnailUrl).toBe('https://i.ytimg.com/vi/validId1234/hqdefault.jpg');
  });
});
