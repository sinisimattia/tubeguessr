<script setup lang="ts">
/**
 * The chrome for pages that name no layout: the page itself, then the footer.
 *
 * The page keeps its own container and spacing. The column is at least a screen tall so the
 * footer sits at the bottom of a short page rather than under its content.
 */
</script>

<template>
  <AppStack class="min-h-screen">
    <AppStack grow>
      <slot />
    </AppStack>
    <AppFooter />
  </AppStack>
</template>
