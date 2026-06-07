import { DEFAULT_VERSION_DIFF_MESSAGES } from '../constants.js';
import type {
  DiffSummary,
  DiffSummaryEvent,
  PublicPluginOptions,
  VersionDiffMessages,
  VisibleDiffState,
} from '../types.js';

function replaceTokens(
  template: string,
  values: Record<string, string | number>,
): string {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

function resolveLocaleMessages(
  options: PublicPluginOptions,
  locale: string | undefined,
): Partial<VersionDiffMessages> | undefined {
  if (!locale) {
    return undefined;
  }

  const language = locale.split('-')[0];

  return options.i18n.messages[locale] ?? options.i18n.messages[language];
}

export function resolveVersionDiffMessages(
  options: PublicPluginOptions,
  locale: string | undefined,
): VersionDiffMessages {
  const defaultLocale = options.i18n.defaultLocale;

  return {
    ...DEFAULT_VERSION_DIFF_MESSAGES.en,
    ...(DEFAULT_VERSION_DIFF_MESSAGES[
      defaultLocale as keyof typeof DEFAULT_VERSION_DIFF_MESSAGES
    ] ?? {}),
    ...(options.i18n.messages[defaultLocale] ?? {}),
    ...(resolveLocaleMessages(options, locale) ?? {}),
  };
}

function formatSummaryEvent(
  event: DiffSummaryEvent,
  messages: VersionDiffMessages,
): string {
  if (event.type === 'added') {
    return replaceTokens(messages.added, { text: event.text });
  }

  if (event.type === 'removed') {
    return replaceTokens(messages.removed, { text: event.text });
  }

  if (event.type === 'changed') {
    return replaceTokens(messages.changed, {
      from: event.from,
      to: event.to,
    });
  }

  if (event.type === 'headingAdded') {
    return replaceTokens(messages.headingAdded, { title: event.title });
  }

  return replaceTokens(messages.headingRemoved, { title: event.title });
}

export function formatVersionDiffSummary(
  state: VisibleDiffState,
  summary: DiffSummary | undefined,
  messages: VersionDiffMessages,
): string[] {
  if (state === 'new') {
    return [messages.newItem];
  }

  if (!summary || summary.events.length === 0) {
    return [messages.updatedFallback];
  }

  return summary.events.map((event) => formatSummaryEvent(event, messages));
}
