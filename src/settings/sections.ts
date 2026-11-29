/**
 * The Settings section registry: one entry per page, in the order the root
 * screen lists them, grouped the way the reference's native settings screen
 * groups its cards. A section's `render` returns its whole page body; it reads
 * live app state through `useSettings()`.
 */

import { createElement, type ReactNode } from 'react';

import { assistant } from '../../modules/hermes-assistant/index.ts';
import type { CodiconName } from '../ui/Codicon.tsx';
import AboutSection from './AboutSection.tsx';
import AssistantSection from './AssistantSection.tsx';
import { AppearanceSection } from './AppearanceSection.tsx';
import ConnectionSection from './ConnectionSection.tsx';
import ModelsSection from './ModelsSection.tsx';
import ProfilesSection from './ProfilesSection.tsx';
import SafetySection from './SafetySection.tsx';
import VoiceSection from './VoiceSection.tsx';

/** The root screen's grouped cards, in order. */
export type SettingsGroup = 'Connections' | 'General' | 'Agents' | 'About';

export const SETTINGS_GROUPS: readonly SettingsGroup[] = ['Connections', 'General', 'Agents', 'About'];

export type SettingsSectionEntry = {
  key: string;
  title: string;
  /** one line under the title on the root list */
  detail?: string;
  icon?: CodiconName;
  /** the root card this section belongs to */
  group: SettingsGroup;
  /**
   * The page owns its own overlay chrome (it is also reachable from the
   * drawer), so opening it pushes that screen instead of the generic route.
   */
  standalone?: boolean;
  render: () => ReactNode;
};

export const SETTINGS_SECTIONS: readonly SettingsSectionEntry[] = [
  // Connections
  { key: 'connection', group: 'Connections', title: 'Connection', detail: 'Gateway, sign-in and sign out', icon: 'server', render: () => createElement(ConnectionSection) },
  { key: 'profiles', group: 'Connections', title: 'Profiles', detail: 'The active profile', icon: 'account', render: () => createElement(ProfilesSection) },
  // General
  { key: 'appearance', group: 'General', title: 'Appearance', detail: 'Skin, mode, accent and Chat Text Size', icon: 'symbol-color', render: () => createElement(AppearanceSection, { heading: false }) },
  { key: 'voice', group: 'General', title: 'Voice', detail: "This profile's dictation and read-aloud providers", icon: 'mic', render: () => createElement(VoiceSection) },
  { key: 'safety', group: 'General', title: 'Safety', detail: 'Approvals, privacy and checkpoints', icon: 'lock', render: () => createElement(SafetySection) },
  // only where Hermes can be the phone's assistant (Android)
  ...(assistant ? [{ key: 'assistant', group: 'General' as const, title: 'Assistant', detail: 'Ask Hermes from any app with the power button', icon: 'sparkle', render: () => createElement(AssistantSection) } satisfies SettingsSectionEntry] : []),
  // Agents
  { key: 'models', group: 'Agents', title: 'Model', detail: 'Default model for new sessions', icon: 'chip', render: () => createElement(ModelsSection) },
  { key: 'capabilities', group: 'Agents', title: 'Capabilities', detail: 'Installed skills, tools and connectors', icon: 'tools', standalone: true, render: () => null },
  // About
  { key: 'about', group: 'About', title: 'About', detail: 'Version, build and updates', icon: 'info', render: () => createElement(AboutSection) },
];
