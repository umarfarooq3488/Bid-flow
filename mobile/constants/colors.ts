/**
 * BidFlow Design System — Color Tokens
 *
 * This is the SINGLE source of truth for all colour values in the app.
 * No hardcoded hex strings anywhere else — always import from here.
 */
export const Colors = {
  /** Deep navy — primary actions, active states */
  primary: '#1E3A5F',
  /** Lighter navy — secondary buttons, hover states */
  primaryLight: '#2E5F9E',
  /** Amber — PARTIAL status, edited badge, warnings */
  accent: '#F59E0B',
  /** Emerald — PASS status, GO decision, saved indicator */
  success: '#10B981',
  /** Red — FAIL status, NO-GO decision, errors */
  danger: '#EF4444',
  /** Near-white — screen backgrounds */
  surface: '#F8FAFC',
  /** Pure white — card backgrounds */
  card: '#FFFFFF',
  /** Slate — card borders, dividers */
  border: '#E2E8F0',
  /** Dark slate — headings, primary text */
  textPrimary: '#1E293B',
  /** Medium slate — subheadings, labels */
  textSecondary: '#64748B',
  /** Light slate — placeholders, timestamps */
  textMuted: '#94A3B8',
} as const;

export type ColorToken = keyof typeof Colors;
