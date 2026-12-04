<script setup lang="ts">
const { t } = useI18n();

/** Where questions about this page and about a player's data go. */
const CONTACT_ADDRESS = 'mattia@snisni.it';

useHead({ title: t('legal.privacy.title') });
</script>

<template>
  <AppContainer as="main" size="md">
    <AppSection size="xl">
      <AppStack gap="lg">
        <AppHeading as="h1" size="xl">{{ t('legal.privacy.title') }}</AppHeading>
        <AppText size="base">{{ t('legal.privacy.intro') }}</AppText>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.privacy.operatorHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.privacy.operator') }}</AppText>
          <AppLink :href="`mailto:${CONTACT_ADDRESS}`">{{ CONTACT_ADDRESS }}</AppLink>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.privacy.youtubeHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.privacy.youtubeApi') }}</AppText>
          <AppStack direction="row" wrap gap="lg">
            <AppLink href="https://policies.google.com/privacy" target="_blank">
              {{ t('legal.links.googlePrivacy') }}
            </AppLink>
            <AppLink href="https://www.youtube.com/t/terms" target="_blank">
              {{ t('legal.links.youtubeTerms') }}
            </AppLink>
          </AppStack>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.privacy.storedHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.privacy.noAccount') }}</AppText>
          <AppText size="base">{{ t('legal.privacy.nickname') }}</AppText>
          <AppText size="base">{{ t('legal.privacy.reconnection') }}</AppText>
          <AppText size="base">{{ t('legal.privacy.playlists') }}</AppText>
          <AppText size="base">{{ t('legal.privacy.address') }}</AppText>
          <AppText size="base">{{ t('legal.privacy.roomAddress') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.privacy.accountsHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.privacy.accounts') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppHeading as="h2" size="md">{{ t('legal.privacy.rightsHeading') }}</AppHeading>
          <AppText size="base">{{ t('legal.privacy.rights') }}</AppText>
        </AppStack>

        <AppStack gap="sm">
          <AppText size="xs" color="muted">{{ t('legal.updated') }}</AppText>
          <AppLink to="/terms">{{ t('legal.links.terms') }}</AppLink>
        </AppStack>
      </AppStack>
    </AppSection>
  </AppContainer>
</template>
