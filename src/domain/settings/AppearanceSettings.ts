import { enumSettingCodec, numberSettingCodec, stringSettingCodec, type SettingDefinition } from './SettingDefinition';

export type BackgroundMode = 'video' | 'classic' | 'custom';

export const BACKGROUND_MODE_SETTING: SettingDefinition<'backgroundMode', BackgroundMode> = {
  key: 'backgroundMode',
  storageKey: 'sticky_notes_background_mode',
  defaultValue: 'classic',
  codec: enumSettingCodec(['video', 'classic', 'custom'] as const)
};

export const BACKGROUND_PALETTE_SETTING: SettingDefinition<'backgroundPalette',
  'warm' | 'ocean' | 'blossom' | 'mint' | 'lavender'> = {
    key: 'backgroundPalette',
    storageKey: 'sticky_notes_background_palette',
    defaultValue: 'warm',
    codec: enumSettingCodec(['warm', 'ocean', 'blossom', 'mint', 'lavender'] as const)
  };

export const GRADIENT_OPACITY_SETTING: SettingDefinition<'gradientOpacity', number> = {
  key: 'gradientOpacity',
  storageKey: 'sticky_notes_gradient_opacity',
  defaultValue: 50,
  codec: numberSettingCodec({ min: 0, max: 100, integer: true })
};

export const BACKGROUND_IMAGE_ID_SETTING: SettingDefinition<'backgroundImageId', string> = {
  key: 'backgroundImageId',
  storageKey: 'sticky_notes_background_image_id',
  defaultValue: '',
  codec: stringSettingCodec()
};

export const BACKGROUND_OPACITY_SETTING: SettingDefinition<'backgroundOpacity', number> = {
  key: 'backgroundOpacity',
  storageKey: 'sticky_notes_background_opacity',
  defaultValue: 28,
  codec: numberSettingCodec({ min: 0, max: 100, integer: true })
};

export type NoteHeaderActionsMode = 'always' | 'hover';

export const NOTE_HEADER_ACTIONS_MODE_SETTING: SettingDefinition<'noteHeaderActionsMode', NoteHeaderActionsMode> = {
  key: 'noteHeaderActionsMode',
  storageKey: 'sticky_notes_note_header_actions_mode',
  defaultValue: 'always',
  codec: enumSettingCodec(['always', 'hover'] as const)
};
