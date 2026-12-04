<script setup lang="ts">
/**
 * An image drawn onto a `<canvas>` rather than shown in an `<img>`.
 *
 * The address is handed to an off-page `Image` and never written into the page: there is no
 * `src`, no link, nothing "copy image address" can read. The canvas takes the picture's own
 * size and scales to its container's width.
 *
 * Nothing is asked of the image's server but the picture itself: no `crossOrigin`, so the
 * request is the same one an `<img>` would make. The canvas is then tainted, which only
 * means this page cannot read the pixels back, which it never does.
 *
 * `loaded` fires once the picture is on the canvas; `failed` when it could not be fetched
 * or drawn. A new `src` starts over, and a picture that arrives for an old one is dropped.
 */
interface Props {
  /** The picture's address. Never rendered. */
  src: string;
  /** What the picture shows, for assistive technology. */
  label: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  /** The picture is on the canvas. */
  loaded: [];
  /** The picture could not be fetched or drawn. */
  failed: [];
}>();

const canvas = ref<HTMLCanvasElement | null>(null);

/** Which load is the newest; a picture for any other is stale. */
let latest = 0;

function draw(source: string): void {
  latest += 1;
  const attempt = latest;
  const picture = new Image();
  picture.onload = () => {
    const target = canvas.value;
    if (attempt !== latest || target === null) return;
    const context = target.getContext('2d');
    if (context === null) {
      emit('failed');
      return;
    }
    target.width = picture.naturalWidth;
    target.height = picture.naturalHeight;
    context.drawImage(picture, 0, 0);
    emit('loaded');
  };
  picture.onerror = () => {
    if (attempt === latest) emit('failed');
  };
  picture.src = source;
}

onMounted(() => draw(props.src));
watch(() => props.src, (source) => draw(source));
onBeforeUnmount(() => {
  // Any picture still on its way belongs to nothing now.
  latest += 1;
});
</script>

<template>
  <canvas ref="canvas" role="img" :aria-label="label" class="block h-auto w-full" />
</template>
