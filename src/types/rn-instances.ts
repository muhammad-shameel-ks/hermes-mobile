/**
 * Instance aliases beUI Native imports from "react-native". RN 0.86 does not
 * export them yet, so the vendored components import them from here instead.
 */

import type { ComponentRef } from 'react';
import type { ScrollView, TextInput, View } from 'react-native';

export type ViewInstance = ComponentRef<typeof View>;
export type TextInputInstance = ComponentRef<typeof TextInput>;
export type ScrollViewInstance = ComponentRef<typeof ScrollView>;
