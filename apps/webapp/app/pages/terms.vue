<script setup lang="ts">
const { t } = useI18n();

useHead({ title: t('legal.terms.title') });
</script>

<template>
  <AppContainer as="main" size="md">
    <AppSection size="xl">
      <AppStack gap="lg">
        <AppHeading as="h1" size="xl">{{ t('legal.terms.title') }}</AppHeading>
        <AppAlert variant="warning">{{ t('legal.reviewNotice') }}</AppAlert>
        <AppText size="base">{{ t('legal.terms.intro') }}</AppText>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.terms.youtubeHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.terms.youtubeApi') }}</AppText>
          <AppLink href="https://www.youtube.com/t/terms" target="_blank">
            {{ t('legal.links.youtubeTerms') }}
          </AppLink>
          <AppText size="base">{{ t('legal.terms.youtubeContent') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.terms.playHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.terms.play') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.terms.useHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.terms.use') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.terms.changesHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.terms.changes') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppText size="xs" color="muted">{{ t('legal.updated') }}</AppText>
          <AppLink to="/privacy">{{ t('legal.links.privacy') }}</AppLink>
        </AppStack>
      </AppStack>
    </AppSection>
  </AppContainer>
</template>
