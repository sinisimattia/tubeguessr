import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { GameCloseCode, GameMode, GuessVisibility, RoomPhase } from '@tubeguessr/core/games/enums';
import { makePlaylistVideoJSON } from '@tubeguessr/core/playlists/testing';
import { heads, mountOptions, route, stubAutoImports } from '~/components/__tests__/harness';
import { usePlaylistImport } from '~/composables/usePlaylistImport';
import { GameServerRefusal } from '~/fetchers/GameServerRefusal';
import { stubBackend } from '~/services/__tests__/stubBackend';
import { useAuthStore } from '~/stores/auth';
import { useGameStore } from '~/stores/game';
import { fakeGameRoom } from '~/test/fakeGameRoom';
import { readRoomReconnection, saveRoomReconnection } from '~/utils/roomReconnection';
import type { FakeGameRoom } from '~/test/fakeGameRoom';
import type { YouTubeIframeApi } from '~/types';
import { GameClientMessage, GameRefusalReason, GameServerMessage } from '~/types';
import RoomPage from '../play/[roomId].vue';

const fetchers = vi.hoisted(() => ({
  createGame: vi.fn(),
  joinGame: vi.fn(),
  reconnectGame: vi.fn(),
}));
// Only the calls that open a connection are faked; listening and sending run for real
// against the fake room.
vi.mock('~/fetchers/game.fetchers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/fetchers/game.fetchers')>()),
  ...fetchers,
}));

const SELF = 'session-self';
const THUMBNAIL_URL = 'https://i.ytimg.com/vi/secretVideoId/maxresdefault.jpg';

type YouTubeWindow = Window & { YT?: YouTubeIframeApi };

/** An `Image` that loads as soon as it is given a source. */
class LoadingImage {
  public onload: (() => void) | null = null;
  public onerror: (() => void) | null = null;
  public naturalWidth = 1280;
  public naturalHeight = 720;
  public set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }
}

/**
 * The room page, through its real composables, stores and organisms, against a fake room
 * for the game server and a model of the backend for the import's videos.
 */
describe('play/[roomId].vue', () => {
  let importId: string;

  /** A room the store already holds, as `/play/new` leaves it, with the import set. */
  function heldRoom(): FakeGameRoom {
    const fake = fakeGameRoom('room-1', SELF);
    useGameStore().adoptRoom(fake.room, 'Ada');
    fake.changeState((state) => {
      state.importId = importId;
    });
    return fake;
  }

  function mountPage() {
    return mount(RoomPage, { global: mountOptions() });
  }

  /** Mounts the page and lets it find out whether this tab can come back into the room. */
  async function mountSettled() {
    const wrapper = mountPage();
    await flushPromises();
    return wrapper;
  }

  beforeEach(async () => {
    stubAutoImports();
    vi.stubGlobal('Image', LoadingImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    (window as YouTubeWindow).YT = {
      Player: vi.fn(function player() {
        return { destroy: vi.fn() };
      }),
    } as unknown as YouTubeIframeApi;
    setActivePinia(createPinia());
    const backend = stubBackend();
    backend.putPlaylist('PLworldplaylist1', [
      makePlaylistVideoJSON({ videoId: 'sky', title: 'Why is the sky blue?', channelId: 'c-1', channelTitle: 'Science' }),
      makePlaylistVideoJSON({ videoId: 'sea', title: 'Why is the sea salty?', channelId: 'c-2', channelTitle: 'Ocean' }),
    ]);
    useAuthStore().adoptTransport(backend.client);
    const importer = usePlaylistImport();
    await importer.importPlaylist('PLworldplaylist1');
    importId = importer.playlistImport.value?.id ?? '';
    route.params = { roomId: 'room-1' };
    fetchers.joinGame.mockReset();
    fetchers.reconnectGame.mockReset();
    sessionStorage.clear();
  });

  afterEach(() => {
    delete (window as YouTubeWindow).YT;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sets a page title', () => {
    mountPage();

    expect(heads).toContainEqual({ title: 'game.room.title' });
  });

  describe('arriving by link', () => {
    it('comes back into the room as the same player after a reload, without asking again', async () => {
      const back = fakeGameRoom('room-1', SELF);
      fetchers.reconnectGame.mockResolvedValue(back.room);
      saveRoomReconnection('room-1', { token: 'room-1:saved', nickname: 'Grace' });

      const wrapper = await mountSettled();
      back.changeState(() => undefined);
      await flushPromises();

      expect(fetchers.reconnectGame).toHaveBeenCalledWith('ws://game.test', 'room-1:saved');
      expect(fetchers.joinGame).not.toHaveBeenCalled();
      expect(wrapper.find('#room-nickname').exists()).toBe(false);
      expect(wrapper.text()).toContain('game.lobby.title');
    });

    it('asks for a nickname when the seat it kept is gone', async () => {
      fetchers.reconnectGame
        .mockRejectedValue(new GameServerRefusal(GameRefusalReason.Unavailable));
      saveRoomReconnection('room-1', { token: 'room-1:saved', nickname: 'Grace' });

      const wrapper = await mountSettled();
      // It tries twice, a second apart, before giving the seat up.
      await vi.waitFor(() => expect(wrapper.find('#room-nickname').exists()).toBe(true), {
        timeout: 3_000,
      });

      expect(fetchers.reconnectGame).toHaveBeenCalledTimes(2);
      expect(wrapper.text()).not.toContain('game.errors.');
      expect(readRoomReconnection('room-1')).toBeNull();
    });

    it('asks for a nickname and joins the room under it', async () => {
      const fake = fakeGameRoom('room-1', SELF);
      fetchers.joinGame.mockResolvedValue(fake.room);
      const wrapper = await mountSettled();
      expect(wrapper.find('#room-nickname').exists()).toBe(true);

      await wrapper.find('#room-nickname').setValue('Grace');
      await wrapper.find('form').trigger('submit');
      await flushPromises();
      fake.changeState(() => undefined);
      await flushPromises();

      expect(fetchers.joinGame).toHaveBeenCalledWith('ws://game.test', 'room-1', 'Grace');
      expect(wrapper.find('#room-nickname').exists()).toBe(false);
      expect(wrapper.text()).toContain('game.lobby.title');
    });

    it('says why the room refused, for a full room', async () => {
      fetchers.joinGame.mockRejectedValue(new GameServerRefusal(GameRefusalReason.RoomFull));
      const wrapper = await mountSettled();

      await wrapper.find('#room-nickname').setValue('Grace');
      await wrapper.find('form').trigger('submit');
      await flushPromises();

      expect(wrapper.text()).toContain('game.errors.roomFull');
      expect(wrapper.find('#room-nickname').exists()).toBe(true);
    });

    it('does not send a blank nickname', async () => {
      const wrapper = await mountSettled();

      await wrapper.find('#room-nickname').setValue('   ');
      await wrapper.find('form').trigger('submit');

      expect(fetchers.joinGame).not.toHaveBeenCalled();
    });
  });

  it('says it is getting the player back in while a dropped connection is recovered', async () => {
    fetchers.reconnectGame.mockReturnValue(new Promise(() => undefined));
    const fake = fakeGameRoom('room-1', SELF);
    useGameStore().adoptRoom(fake.room, 'Ada', 'ws://game.test');
    const wrapper = await mountSettled();

    fake.drop();
    await flushPromises();

    expect(wrapper.text()).toContain('game.room.reconnecting');
    expect(wrapper.text()).not.toContain('game.room.connectionLost');
  });

  it('uses the connection the store already holds rather than joining again', async () => {
    heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    expect(fetchers.joinGame).not.toHaveBeenCalled();
    expect(wrapper.find('#room-nickname').exists()).toBe(false);
    expect(wrapper.text()).toContain('game.lobby.title');
    expect(wrapper.text()).toContain('http://localhost:3001/play/room-1');
  });

  it('lets the host start the game', async () => {
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    await wrapper.find('[data-start-game]').trigger('click');

    expect(fake.sent).toEqual([{ type: GameClientMessage.Start, message: undefined }]);
  });

  it('draws the round, acknowledges it with its round, and guesses the picked video', async () => {
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
    await flushPromises();
    expect(wrapper.find('canvas').exists()).toBe(true);
    expect(wrapper.html()).not.toContain('secretVideoId');
    // ADR-0014: no YouTube player during a round, only at the reveal.
    expect(wrapper.find('iframe').exists()).toBe(false);
    expect((window as YouTubeWindow).YT?.Player).not.toHaveBeenCalled();
    expect(fake.sent).toEqual([
      { type: GameClientMessage.ThumbnailLoaded, message: { roundIndex: 1 } },
    ]);

    fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: Date.now() + 30_000 });
    await flushPromises();
    await wrapper.find('#video-search').setValue('salty');
    await wrapper.find('[data-search-result]').trigger('click');
    await wrapper.find('[data-lock-in]').trigger('click');

    expect(fake.sent.at(-1)).toEqual({
      type: GameClientMessage.Guess,
      message: { videoId: 'sea', channelId: 'c-2' },
    });
  });

  it('keeps guessing open when this device\'s clock says the deadline has passed', async () => {
    // A device clock running ahead must not lock an honest player out: the server, whose
    // clock decides, refuses a late guess itself.
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
    fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: Date.now() - 60_000 });
    await flushPromises();

    expect((wrapper.find('#video-search').element as HTMLInputElement).disabled).toBe(false);
    await wrapper.find('#video-search').setValue('salty');
    await wrapper.find('[data-search-result]').trigger('click');
    await wrapper.find('[data-lock-in]').trigger('click');
    expect(fake.sent.at(-1)).toEqual({
      type: GameClientMessage.Guess,
      message: { videoId: 'sea', channelId: 'c-2' },
    });
  });

  it('does not let a player guess before the round timer starts', async () => {
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
    await flushPromises();

    expect((wrapper.find('#video-search').element as HTMLInputElement).disabled).toBe(true);
  });

  it('offers the channel list in guess-the-channel mode', async () => {
    const fake = heldRoom();
    fake.changeState((state) => {
      state.settings.mode = GameMode.GuessTheChannel;
    });
    const wrapper = mountPage();
    await flushPromises();

    fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
    fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: Date.now() + 30_000 });
    await flushPromises();

    expect(wrapper.findAll('[data-search-result]').map((result) => result.text())).toEqual(['Ocean', 'Science']);
  });

  it('shows the reveal with the official player, and the standings at the end', async () => {
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();
    const hit = {
      basePoints: 5000, speedBonus: 0, total: 5000, channelCorrect: true, videoCorrect: true,
    };

    fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
    fake.deliver(GameServerMessage.RoundReveal, {
      answer: makePlaylistVideoJSON({ videoId: 'sky', title: 'Why is the sky blue?', channelId: 'c-1' }),
      scores: { [SELF]: hit },
      picks: { [SELF]: 'sky' },
      channelPicks: { [SELF]: 'c-1' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Why is the sky blue?');
    expect(wrapper.text()).toContain('game.reveal.points|{"points":5000}');
    expect((window as YouTubeWindow).YT?.Player).toHaveBeenCalled();

    await wrapper.find('[data-next-round]').trigger('click');
    expect(fake.sent.at(-1)).toEqual({ type: GameClientMessage.Next, message: undefined });

    fake.deliver(GameServerMessage.GameFinished, {
      standings: [{ sessionId: SELF, nickname: 'Ada', score: 5000, rank: 1 }],
    });
    await flushPromises();

    expect(wrapper.find('[data-standing-row]').text()).toContain('Ada');

    // The host plays again: the request goes out, and the room's answer brings the lobby back.
    await wrapper.find('[data-play-again]').trigger('click');
    expect(fake.sent.at(-1)).toEqual({ type: GameClientMessage.PlayAgain, message: undefined });

    fake.deliver(GameServerMessage.GameRestarted, undefined);
    await flushPromises();

    expect(wrapper.find('[data-standing-row]').exists()).toBe(false);
    expect(wrapper.find('[data-play-again]').exists()).toBe(false);
  });

  it('waits quietly for the next round when it arrives during a reveal', async () => {
    const fake = heldRoom();
    fake.changeState((state) => {
      state.phase = RoomPhase.Reveal;
    });
    const wrapper = mountPage();
    await flushPromises();

    expect(wrapper.text()).toContain('game.room.waitingForNextRound');
  });

  it('says when the connection is lost', async () => {
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    fake.drop();
    await flushPromises();

    expect(wrapper.text()).toContain('game.room.connectionLost');
  });

  describe('in a streamer room', () => {
    const HOST = 'session-host';
    const VIEWER = 'session-viewer';

    /** The streamer's tab: a spectating host who sees every viewer. */
    function hostRoom(): FakeGameRoom {
      const fake = fakeGameRoom('room-1', HOST);
      useGameStore().adoptRoom(fake.room, 'Streamer');
      fake.changeState((state) => {
        state.importId = importId;
        state.hostSessionId = HOST;
        state.settings.streamerMode = true;
        state.players = new Map([
          [HOST, { nickname: 'Streamer', score: 0, hasLockedIn: false, connectedAt: 1, spectator: true }],
          [VIEWER, { nickname: 'Grace', score: 0, hasLockedIn: false, connectedAt: 2 }],
          ['session-third', { nickname: 'Linus', score: 0, hasLockedIn: false, connectedAt: 3 }],
        ]);
        state.viewerCount = 2;
      });
      return fake;
    }

    /** A viewer's tab: its state holds only its own entry. */
    function viewerRoom(): FakeGameRoom {
      const fake = fakeGameRoom('room-1', VIEWER);
      useGameStore().adoptRoom(fake.room, 'Grace', 'ws://game.test');
      fake.changeState((state) => {
        state.importId = importId;
        state.hostSessionId = HOST;
        state.settings.streamerMode = true;
        state.settings.guessVisibility = GuessVisibility.Live;
        state.players = new Map([
          [VIEWER, { nickname: 'Grace', score: 0, hasLockedIn: false, connectedAt: 2 }],
        ]);
        state.viewerCount = 2;
      });
      return fake;
    }

    const leaderboard = {
      top: [{ sessionId: 'session-third', nickname: 'Linus', score: 5000, rank: 1 }],
      own: { sessionId: VIEWER, nickname: 'Grace', score: 0, rank: 2 },
      total: 2,
    };

    it('shows the host the viewers, without the host, and removes one on confirmation', async () => {
      const fake = hostRoom();
      const wrapper = mount(RoomPage, { global: { ...mountOptions(), stubs: { teleport: true } } });
      await flushPromises();

      const rows = wrapper.findAll('[data-viewer-row]').map((row) => row.text());
      expect(rows).toHaveLength(2);
      expect(rows.join()).not.toContain('Streamer');
      expect(wrapper.text()).toContain('game.lobby.viewers|{"count":2}');

      await wrapper.findAll('[data-kick]')[0]?.trigger('click');
      await wrapper.findAll('button')
        .filter((button) => button.text() === 'game.viewers.kick')
        .at(-1)
        ?.trigger('click');

      expect(fake.sent.at(-1))
        .toEqual({ type: GameClientMessage.Kick, message: { sessionId: VIEWER } });
    });

    it('gives the host no guess input during a round, only the count and skip', async () => {
      const fake = hostRoom();
      const wrapper = await mountSettled();

      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
      fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: Date.now() + 30_000 });
      fake.changeState((state) => {
        state.lockedInCount = 1;
      });
      await flushPromises();

      expect(wrapper.find('canvas').exists()).toBe(true);
      expect(wrapper.find('#video-search').exists()).toBe(false);
      expect(wrapper.find('[data-player-row]').exists()).toBe(false);
      expect(wrapper.text()).toContain('game.streamer.lockedIn|{"count":1,"total":2}');
      expect(wrapper.findAll('[data-viewer-row]')).toHaveLength(2);

      await wrapper.find('[data-skip-round]').trigger('click');
      expect(fake.sent.at(-1)).toEqual({ type: GameClientMessage.Skip, message: undefined });
    });

    it('shows a viewer their own name and the viewer count in the lobby', async () => {
      viewerRoom();
      const wrapper = await mountSettled();

      expect(wrapper.text()).toContain('Grace');
      expect(wrapper.text()).toContain('game.lobby.viewers|{"count":2}');
      expect(wrapper.find('[data-start-game]').exists()).toBe(false);
      expect(wrapper.find('[data-viewer-row]').exists()).toBe(false);
    });

    it('lets a viewer guess, and shows the pick summary once it arrives', async () => {
      const fake = viewerRoom();
      const wrapper = await mountSettled();

      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
      fake.deliver(GameServerMessage.RoundTimer, { roundEndsAt: Date.now() + 30_000 });
      await flushPromises();
      expect(wrapper.find('#video-search').exists()).toBe(true);
      expect(wrapper.find('[data-skip-round]').exists()).toBe(false);
      expect(wrapper.text()).toContain('game.streamer.lockedIn|{"count":0,"total":2}');

      fake.deliver(GameServerMessage.PickSummary, {
        lockedInCount: 2,
        viewerCount: 2,
        picks: [{ videoId: 'sky', channelId: 'c-1', count: 2 }],
      });
      await flushPromises();

      expect(wrapper.find('[data-pick-share]').text()).toContain('Why is the sky blue?');
    });

    it('shows a viewer the top list and their own place at the reveal and at the end', async () => {
      const fake = viewerRoom();
      const wrapper = await mountSettled();

      fake.deliver(GameServerMessage.RoundStart, { roundIndex: 1, thumbnailUrl: THUMBNAIL_URL });
      fake.deliver(GameServerMessage.ViewerReveal, {
        answer: makePlaylistVideoJSON({ videoId: 'sky', title: 'Why is the sky blue?', channelId: 'c-1' }),
        skipped: true,
        leaderboard,
        own: {
          score: {
            basePoints: 0, speedBonus: 0, total: 0, channelCorrect: false, videoCorrect: false,
          },
          videoId: null,
          channelId: null,
        },
        picks: { lockedInCount: 0, viewerCount: 2, picks: [] },
      });
      await flushPromises();

      expect(wrapper.text()).toContain('Why is the sky blue?');
      expect(wrapper.text()).toContain('game.reveal.skipped');
      expect(wrapper.find('[data-leaderboard-row]').text()).toContain('Linus');
      expect(wrapper.find('[data-own-row]').text()).toContain('game.leaderboard.ownRank|{"rank":2,"total":2}');
      expect(wrapper.find('[data-next-round]').exists()).toBe(false);

      fake.deliver(GameServerMessage.ViewerFinished, { leaderboard });
      await flushPromises();

      expect(wrapper.text()).toContain('game.standings.title');
      expect(wrapper.find('[data-own-row]').exists()).toBe(true);
    });

    it('tells a removed viewer why, and does not try to get back in', async () => {
      const fake = viewerRoom();
      const wrapper = await mountSettled();

      fake.drop(GameCloseCode.Kicked);
      await flushPromises();

      expect(wrapper.text()).toContain('game.ended.kicked');
      expect(wrapper.text()).not.toContain('game.room.reconnecting');
      expect(fetchers.reconnectGame).not.toHaveBeenCalled();
    });

    it('tells a viewer when the streamer closed the room', async () => {
      const fake = viewerRoom();
      const wrapper = await mountSettled();

      fake.drop(GameCloseCode.ClosedByHost);
      await flushPromises();

      expect(wrapper.text()).toContain('game.ended.closedByHost');
      expect(fetchers.reconnectGame).not.toHaveBeenCalled();
    });
  });

  it('leaves the room when the page goes away', async () => {
    const fake = heldRoom();
    const wrapper = mountPage();
    await flushPromises();

    wrapper.unmount();
    await flushPromises();

    expect(fake.leave).toHaveBeenCalledTimes(1);
    expect(useGameStore().room).toBeNull();
  });
});
