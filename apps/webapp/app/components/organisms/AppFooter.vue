<script setup lang="ts">
/**
 * The strip across the bottom: the links YouTube's API policies require (its Terms of Service
 * and a privacy policy) and the statement that the app uses YouTube API Services (RFC-0001 §3).
 *
 * The YouTube link is external and opens in a new tab; the other two are this app's own pages.
 */
interface Props {
  containerSize?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

withDefaults(defineProps<Props>(), {
  containerSize: 'xl',
});

const { t } = useI18n();
</script>

<template>
  <AppStack as="footer" class="border-t border-neutral-200 bg-surface">
    <AppContainer :size="containerSize">
      <AppStack gap="sm" class="py-6">
        <AppStack as="nav" direction="row" wrap gap="lg" :aria-label="t('common.footer.label')">
          <AppLink to="/terms" variant="nav">{{ t('common.footer.terms') }}</AppLink>
          <AppLink to="/privacy" variant="nav">{{ t('common.footer.privacy') }}</AppLink>
          <AppLink
            href="https://www.youtube.com/t/terms"
            target="_blank"
            variant="nav"
          >
            {{ t('common.footer.youtubeTerms') }}
          </AppLink>
        </AppStack>
        <AppText size="xs" color="muted">{{ t('common.footer.credit') }}</AppText>
      </AppStack>
    </AppContainer>
  </AppStack>
</template>
