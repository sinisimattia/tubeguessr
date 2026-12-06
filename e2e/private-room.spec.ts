import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/**
 * Two players play a private room from the link to the final standings.
 *
 * The host imports the fixture playlist, creates a 2-round room (10 s timer, live guess
 * visibility), a guest opens the room link in a second browser context and joins as `B`,
 * and both play both rounds.
 *
 * **What it runs against.** The docker dev stack, with the backend's fixture YouTube
 * adapter (no API key): webapp on http://localhost:3001, game server on ws://localhost:2567.
 * The fixture playlist has 7 playable videos across 3 channels. Thumbnails are real
 * `i.ytimg.com` images, so the browser needs internet access.
 *
 * **How to run it.**
 *
 *   1. `npx playwright install chromium`   (once, about 150 MB)
 *   2. `npm run dev:up`                    (wait until webapp, backend and game-server are healthy)
 *   3. `npx nx e2e e2e`                    (or `npx nx e2e e2e -- --headed` to watch it)
 *
 * `npx nx e2e-list e2e` lists the tests without a browser. `E2E_BASE_URL` points the suite
 * at a webapp that is not on port 3001.
 *
 * **What it does not assert.** The reveal's YouTube player. The fixture video ids are not
 * real YouTube ids, so YouTube's IFrame API refuses them and leaves no iframe to look at.
 * The thumbnail itself is a canvas with a cross-origin image, which cannot be read back, so
 * "both see the same thumbnail" is checked as both showing the same round with a drawn
 * canvas; the server sends one thumbnail per round to everyone.
 */

const PLAYLIST_LINK = 'https://www.youtube.com/playlist?list=PLfixture0001';
const ROUND_COUNT = 2;
const YOUTUBE_FRAME = [
  'iframe[src*="youtube.com"]',
  'iframe[src*="youtube-nocookie.com"]',
  'iframe[title="YouTube video player"]',
].join(', ');

/** Titles of the fixture videos, all of which contain "Fixture:". */
const ANSWER_HEADING = /^Fixture: /;

async function createRoomAsHost(page: Page): Promise<string> {
  await page.goto('/play/new');
  // The form is server-rendered: submitting before hydration would be a native form post.
  await page.waitForLoadState('networkidle');

  await page.getByLabel('YouTube playlist link').fill(PLAYLIST_LINK);
  await page.getByRole('button', { name: 'Import playlist' }).click();
  await expect(page.getByText('Playable videos: 7. Channels: 3.')).toBeVisible();

  await page.getByLabel('Rounds', { exact: true }).fill(String(ROUND_COUNT));
  // 10 s is the brief's value and deliberate: the round ends as soon as both players have
  // locked in, and the guest locks in within a second of the host.
  await page.getByLabel('Seconds per round').fill('10');
  await page.getByRole('radio', { name: /^Live/ }).check();
  await page.getByLabel('Your nickname').fill('A');
  await page.getByRole('button', { name: 'Create game' }).click();

  await page.waitForURL(/\/play\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Waiting for players' })).toBeVisible();
  return page.url();
}

async function joinAsGuest(page: Page, roomLink: string): Promise<void> {
  await page.goto(roomLink);
  await page.getByLabel('Your nickname').fill('B');
  await page.getByRole('button', { name: 'Join game' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for players' })).toBeVisible();
}

/** Searches the playlist for `query`, picks the first match and locks it in. */
async function guess(page: Page, query: string): Promise<void> {
  await page.getByLabel('Search the playlist').fill(query);
  await page.getByRole('button', { name: new RegExp(query) }).first().click();
  // Enabled only once every player's thumbnail has loaded and the timer is running.
  await page.getByRole('button', { name: 'Lock in' }).click();
}

/** The list rows that name `pick` as somebody's locked-in guess, not search results. */
function lockedPickRows(page: Page, pick: string): Locator {
  return page.locator('[data-player-row]').filter({ hasText: pick });
}

/**
 * No YouTube player on the page. Scoped to YouTube's frames: Nuxt DevTools can mount an
 * iframe of its own on the dev stack. The title is matched too, because YouTube's player
 * frame can have an empty `src` when the IFrame API refuses a video id.
 */
async function expectNoYouTubeFrame(page: Page): Promise<void> {
  await expect(page.locator(YOUTUBE_FRAME)).toHaveCount(0);
}

async function expectRound(page: Page, roundIndex: number): Promise<void> {
  await expect(page.getByText(`Round ${roundIndex} of ${ROUND_COUNT}`)).toBeVisible();
  await expect(page.getByRole('img', { name: 'The thumbnail of the video to guess' })).toBeVisible();
  await expect(page.getByText('Thumbnail from YouTube')).toBeVisible();
}

test('two players play a private room to the final standings', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  try {
    const roomLink = await createRoomAsHost(host);
    await joinAsGuest(guest, roomLink);

    // The lobby lists both players on both screens.
    for (const page of [host, guest]) {
      await expect(page.getByText('Players: 2')).toBeVisible();
    }

    await host.getByRole('button', { name: 'Start game' }).click();

    // Round 1: the same round on both screens, a drawn thumbnail, and no YouTube player.
    for (const page of [host, guest]) {
      await expectRound(page, 1);
      await expectNoYouTubeFrame(page);
    }

    // The host locks in first. The guest, still guessing, must not see the host's pick.
    await guess(host, 'Ocean');
    await expect(lockedPickRows(host, 'Fixture: Ocean Waves')).toHaveCount(1);
    await expect(guest.getByText('Locked in')).toBeVisible();
    await guest.getByLabel('Search the playlist').fill('Sourdough');
    await expect(lockedPickRows(guest, 'Fixture: Ocean Waves')).toHaveCount(0);
    await expectNoYouTubeFrame(guest);

    // Once the guest locks in too, every player has locked in and the round ends.
    await guest.getByRole('button', { name: /Sourdough/ }).first().click();
    await guest.getByRole('button', { name: 'Lock in' }).click();

    // Reveal: both see the same answer and the host moves the game on.
    const hostAnswer = host.getByRole('heading', { name: ANSWER_HEADING });
    const guestAnswer = guest.getByRole('heading', { name: ANSWER_HEADING });
    await expect(hostAnswer).toBeVisible();
    await expect(guestAnswer).toBeVisible();
    expect(await guestAnswer.innerText()).toBe(await hostAnswer.innerText());
    await expect(guest.getByText('Waiting for the host to continue.')).toBeVisible();

    await host.getByRole('button', { name: 'Next round' }).click();

    // Round 2, played the same way.
    for (const page of [host, guest]) {
      await expectRound(page, 2);
      await expectNoYouTubeFrame(page);
    }
    await guess(host, 'Alphabet');
    await guess(guest, 'Alphabet');

    await expect(host.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
    await expect(guest.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
    await host.getByRole('button', { name: 'Show the results' }).click();

    // Final standings: the same two players, in the same order, on both screens.
    for (const page of [host, guest]) {
      await expect(page.getByRole('heading', { name: 'Final standings' })).toBeVisible();
      await expect(page.locator('[data-standing-row]')).toHaveCount(2);
    }
    const hostStandings = await host.locator('[data-standing-row]').allInnerTexts();
    const guestStandings = await guest.locator('[data-standing-row]').allInnerTexts();
    // The "You" badge differs per screen; the nicknames and points do not.
    const withoutYou = (rows: string[]): string[] => rows.map((row) => row.replace(/\s*You\s*/, ' ').replace(/\s+/g, ' ').trim());
    expect(withoutYou(guestStandings)).toEqual(withoutYou(hostStandings));
    const nicknames = withoutYou(hostStandings).map((row) => row.split(' ')[1]);
    expect([...nicknames].sort()).toEqual(['A', 'B']);

    // Play again: only the host has the button; both land back in the same room's lobby,
    // still two players, and the new game starts at round 1 with scores back at zero.
    await expect(guest.getByRole('button', { name: 'Play again' })).toHaveCount(0);
    await expect(guest.getByText('The host can start another game in this room.')).toBeVisible();
    const roomUrl = host.url();
    await host.getByRole('button', { name: 'Play again' }).click();
    for (const page of [host, guest]) {
      await expect(page.getByRole('heading', { name: 'Waiting for players' })).toBeVisible();
      await expect(page.getByText('Players: 2')).toBeVisible();
    }
    expect(host.url()).toBe(roomUrl);
    await host.getByRole('button', { name: 'Start game' }).click();
    for (const page of [host, guest]) await expectRound(page, 1);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

/**
 * A reload is a dropped connection: the game server holds the seat for its reconnection
 * window, and the room page uses the token the tab kept to come back as the same player,
 * without asking for a nickname again.
 */
test('a player who reloads mid-round comes back as themselves', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  try {
    const roomLink = await createRoomAsHost(host);
    await joinAsGuest(guest, roomLink);
    await expect(host.getByText('Players: 2')).toBeVisible();

    // The host reloads in the lobby and keeps the room: still the host, still two players.
    await host.reload();
    await expect(host.getByRole('heading', { name: 'Waiting for players' })).toBeVisible();
    await expect(host.getByLabel('Your nickname')).toHaveCount(0);
    await expect(host.getByText('Players: 2')).toBeVisible();
    await host.getByRole('button', { name: 'Start game' }).click();

    for (const page of [host, guest]) await expectRound(page, 1);

    // The guest reloads during the round and lands back in it, under the same nickname.
    await guest.reload();
    await expectRound(guest, 1);
    await expect(guest.getByLabel('Your nickname')).toHaveCount(0);
    await expect(host.getByText('Players: 2')).toHaveCount(0);

    // Both lock in and the round ends: the server counts the guest as one player, not two.
    await guess(host, 'Ocean');
    await guess(guest, 'Ocean');
    for (const page of [host, guest]) {
      await expect(page.getByRole('heading', { name: ANSWER_HEADING })).toBeVisible();
    }
    // The reveal lists two players, both with their pick: the guest's guess, made after the
    // reload, counted for the same seat.
    const revealRows = host.getByRole('listitem');
    await expect(revealRows).toHaveCount(2);
    await expect(revealRows.filter({ hasText: 'Fixture: Ocean Waves' })).toHaveCount(2);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
