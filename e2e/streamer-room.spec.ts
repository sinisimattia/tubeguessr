import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * A streamer hosts two viewers through a streamer-mode room (RFC-0001 §5.7).
 *
 * The host creates a 2-round streamer room; viewers `V1` and `V2` join from the link. The
 * host sees both in the viewer list and removes `V2`, who is told so and cannot join again.
 * The host skips round 1, `V1` plays round 2, and the game ends on the leaderboard. Finally
 * the host leaves and `V1` is told the streamer closed the room.
 *
 * Runs against the docker dev stack, like `private-room.spec.ts` (see there for how). Every
 * browser here reaches the game server from the same address, so once `V2` is removed no new
 * join from this machine would be admitted: the test makes every join before the kick.
 */

const PLAYLIST_LINK = 'https://www.youtube.com/playlist?list=PLfixture0001';
const ROUND_COUNT = 2;
const ANSWER_HEADING = /^Fixture: /;

async function createStreamerRoom(page: Page): Promise<string> {
  await page.goto('/play/new');
  await page.waitForLoadState('networkidle');
  await page.getByLabel('YouTube playlist link').fill(PLAYLIST_LINK);
  await page.getByRole('button', { name: 'Import playlist' }).click();
  await expect(page.getByText('Playable videos: 7. Channels: 3.')).toBeVisible();

  await page.getByLabel('Rounds', { exact: true }).fill(String(ROUND_COUNT));
  await page.getByLabel('Seconds per round').fill('10');
  await page.getByRole('radio', { name: /^Live/ }).check();
  await page.getByLabel('Streamer mode').check();
  await page.getByLabel('Your nickname').fill('Streamer');
  await page.getByRole('button', { name: 'Create game' }).click();

  // `/play/new` itself matches `/play/<id>`, so wait for the lobby, not just the URL.
  await expect(page.getByRole('heading', { name: 'Waiting for players' })).toBeVisible();
  return page.url();
}

async function joinAsViewer(page: Page, roomLink: string, nickname: string): Promise<void> {
  await page.goto(roomLink);
  await page.getByLabel('Your nickname').fill(nickname);
  await page.getByRole('button', { name: 'Join game' }).click();
  await expect(page.getByText('Waiting for the host to start the game.')).toBeVisible();
}

test('a streamer hosts viewers, removes one, skips a round and closes the room', async ({ browser }) => {
  const contexts = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  const [host, viewer, removed] = await Promise.all(contexts.map((context) => context.newPage()));

  try {
    const roomLink = await createStreamerRoom(host);
    // With no viewers the streamer cannot start.
    await expect(host.getByText('The game can start once at least one viewer has joined.')).toBeVisible();

    await joinAsViewer(viewer, roomLink, 'V1');
    await joinAsViewer(removed, roomLink, 'V2');

    // The host sees both viewers; a viewer sees the count, not the list.
    await expect(host.locator('[data-viewer-row]')).toHaveCount(2);
    await expect(viewer.getByText('Viewers: 2')).toBeVisible();
    await expect(viewer.locator('[data-viewer-row]')).toHaveCount(0);

    // Removing V2: confirmed, V2 is told, and the link no longer lets them in.
    await host.getByRole('button', { name: 'Remove V2' }).click();
    // The confirmation's button; each row's own button is named "Remove <nickname>".
    await host.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(removed.getByText('You were removed by the host.')).toBeVisible();
    await expect(host.locator('[data-viewer-row]')).toHaveCount(1);
    await removed.goto(roomLink);
    await removed.getByLabel('Your nickname').fill('V2 again');
    await removed.getByRole('button', { name: 'Join game' }).click();
    await expect(
      removed.getByText('The host removed someone from your network, so this room no longer lets you in.'),
    ).toBeVisible();

    await host.getByRole('button', { name: 'Start game' }).click();

    // Round 1: the streamer has no guess input and skips it.
    await expect(viewer.getByText(`Round 1 of ${ROUND_COUNT}`)).toBeVisible();
    await expect(host.getByText(`Round 1 of ${ROUND_COUNT}`)).toBeVisible();
    await expect(host.getByLabel('Search the playlist')).toHaveCount(0);
    await host.getByRole('button', { name: 'Skip round' }).click();
    for (const page of [host, viewer]) {
      await expect(page.getByText('Round skipped. Nobody scores it.')).toBeVisible();
      await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
    }
    await host.getByRole('button', { name: 'Next round' }).click();

    // Round 2: the viewer locks in, which ends the round (the only viewer has locked in).
    await expect(viewer.getByText(`Round 2 of ${ROUND_COUNT}`)).toBeVisible();
    await viewer.getByLabel('Search the playlist').fill('Ocean');
    await viewer.getByRole('button', { name: /Ocean/ }).first().click();
    await viewer.getByRole('button', { name: 'Lock in' }).click();
    for (const page of [host, viewer]) {
      await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
    }
    await host.getByRole('button', { name: 'Show the results' }).click();

    // The leaderboard: one viewer, never the streamer.
    for (const page of [host, viewer]) {
      await expect(page.locator('[data-leaderboard-row]')).toHaveCount(1);
      await expect(page.locator('[data-leaderboard-row]')).toContainText('V1');
      await expect(page.locator('[data-leaderboard-row]')).not.toContainText('Streamer');
    }

    // The streamer leaves on purpose: following a link inside the app leaves the room (a full
    // page load or a closed tab only drops the connection). The room closes for the viewer.
    await host.getByRole('link', { name: 'Terms', exact: true }).click();
    await expect(viewer.getByText('The streamer closed the room.')).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
