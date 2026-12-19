/** The one place the site's name lives. The name is not decided yet: change SITE_NAME here and rebuild. */
export const SITE_NAME = 'Family Games';

export const SITE = {
  name: SITE_NAME,
  description: 'Free Christmas and New Year games to play with family in other cities. One link, everyone joins from their own phone.',
  /** The game page. Set VITE_APPACHAN_URL when the game is hosted somewhere else. */
  appachanUrl: (import.meta.env.VITE_APPACHAN_URL as string | undefined) || '/appachan/',
  github: (import.meta.env.VITE_GITHUB_URL as string | undefined) || 'https://github.com/photon457/unamed_aws_winter_hack_website',
  demoVideo: (import.meta.env.VITE_DEMO_VIDEO_URL as string | undefined) || '',
} as const;
