import { toast } from '@/components/ui/sonner';

/**
 * Build a public deep link to a story.
 * /s/<id> is a server-rendered share page: crawlers get story-specific
 * og: metadata, browsers are redirected to the live globe with the story
 * popup open (/app?story=<id>) — no sign-in wall.
 */
export function buildStoryShareUrl(articleId: string, origin: string = window.location.origin): string {
  return `${origin}/s/${encodeURIComponent(articleId)}`;
}

/** Extract the ?story= deep-link id from a location.search string. */
export function getStoryIdFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get('story');
  return id && id.trim().length > 0 ? id : null;
}

/**
 * Share a story link: native share sheet where available (mobile),
 * clipboard copy + toast everywhere else.
 */
export async function shareStory(articleId: string, title: string): Promise<void> {
  const url = buildStoryShareUrl(articleId);

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url });
      return;
    } catch (err) {
      // User dismissed the share sheet — not an error
      if ((err as Error).name === 'AbortError') return;
      // Otherwise fall through to clipboard
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link copied — it opens this story on the globe.');
  } catch {
    toast.error('Could not copy the link. You can share the page URL instead.');
  }
}
