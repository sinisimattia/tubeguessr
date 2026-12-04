<script setup lang="ts">
import type { YouTubePlayer } from '~/types';
import { YouTubePlayerHost } from '~/types';
import { loadYouTubeIframeApi } from '~/utils/loadYouTubeIframeApi';

/**
 * YouTube's official embedded player, through its IFrame Player API, untouched.
 *
 * YouTube's rules forbid covering, cropping or blocking the player, and ask for a viewport
 * of at least 200×200 (RFC-0001 §3, ADR-0014). So the frame holds the player and nothing
 * else: no overlay, no sibling, no `overflow: hidden`, no scaling. It is 16:9 at the
 * container's width and never smaller than 200×200.
 *
 * The API script is loaded from YouTube on first use, in the browser only. `host` picks the
 * standard or the privacy-enhanced (`youtube-nocookie.com`) host; which one a video needs is
 * the caller's decision (`youTubePlayerHost`).
 */
interface Props {
  /** The video to load. */
  videoId: string;
  /** Where the player is loaded from. */
  host?: YouTubePlayerHost;
}

const props = withDefaults(defineProps<Props>(), {
  host: YouTubePlayerHost.Standard,
});

const frame = ref<HTMLElement | null>(null);

let player: YouTubePlayer | null = null;
let unmounted = false;

async function create(): Promise<void> {
  const api = await loadYouTubeIframeApi();
  if (unmounted || frame.value === null) return;
  player?.destroy();
  // The API replaces the element it is given with its iframe, so it gets a fresh one each
  // time rather than an element this template renders.
  const mountPoint = document.createElement('div');
  frame.value.replaceChildren(mountPoint);
  player = new api.Player(mountPoint, {
    videoId: props.videoId,
    host: props.host,
    width: '100%',
    height: '100%',
    // `rel: 0` keeps related videos to the same channel; nothing here hides YouTube's own UI.
    playerVars: { rel: 0, playsinline: 1 },
  });
}

/**
 * Makes the player, and lets a refusal end there: YouTube throws for an id it rejects and
 * leaves its own empty frame, which is all there is to show for it.
 */
function createQuietly(): void {
  create().catch(() => undefined);
}

onMounted(createQuietly);
watch(() => [props.videoId, props.host], createQuietly);

onBeforeUnmount(() => {
  unmounted = true;
  player?.destroy();
  player = null;
});
</script>

<template>
  <!-- The frame: the player is its only child, and nothing is layered over it. -->
  <div ref="frame" class="aspect-video w-full min-h-player min-w-player" />
</template>
