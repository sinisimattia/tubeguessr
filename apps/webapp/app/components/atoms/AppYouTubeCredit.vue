<script setup lang="ts">
/**
 * The visible "from YouTube" credit, with YouTube's play-button mark.
 *
 * YouTube's rules require content, thumbnails included, to be identified as coming from
 * YouTube, with its branding, and never obscured (RFC-0001 §3). The text comes in as a prop
 * so the caller translates it; the mark is decorative beside it.
 */
interface Props {
  /** The credit, e.g. "Thumbnail from YouTube". */
  label: string;
}

defineProps<Props>();
</script>

<template>
  <span class="inline-flex items-center gap-1.5 text-xs text-neutral-600">
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 28 20"
      class="h-3.5 w-auto"
    >
      <!-- YouTube's play-button mark, in YouTube's own red: brand art, not a theme colour. -->
      <path
        d="M27.4 3.1A3.5 3.5 0 0 0 25 .6C22.8 0 14 0 14 0S5.2 0 3 .6A3.5 3.5 0 0 0 .6 3.1
          36 36 0 0 0 0 10a36 36 0 0 0 .6 6.9A3.5 3.5 0 0 0 3 19.4c2.2.6 11 .6 11 .6s8.8 0 11-.6
          a3.5 3.5 0 0 0 2.4-2.5A36 36 0 0 0 28 10a36 36 0 0 0-.6-6.9Z"
        fill="#FF0000"
      />
      <path d="M11.2 14.3 18.5 10l-7.3-4.3v8.6Z" fill="#FFFFFF" />
    </svg>
    <span>{{ label }}</span>
  </span>
</template>
