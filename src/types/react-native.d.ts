/**
 * beUI Native targets a React Native release whose public types export these
 * instance aliases. RN 0.86 exports the components themselves but not the
 * aliases, so declare them here instead of editing vendored component files.
 */

import type { ComponentRef } from 'react';
import type { ScrollView, TextInput, View } from 'react-native';

declare module 'react-native' {
  export type ViewInstance = ComponentRef<typeof View>;
  export type TextInputInstance = ComponentRef<typeof TextInput>;
  export type ScrollViewInstance = ComponentRef<typeof ScrollView>;
}
