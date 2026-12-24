/** English messages. Every other language file must have the same keys. */
export const en = {
  close: 'Close',
  'skip.main': 'Skip to the main content',
  'nav.label': 'Views',
  'nav.wall': 'Wall',
  'nav.findings': 'Findings',
  'theme.toDark': 'Use the dark theme',
  'theme.toLight': 'Use the light theme',
  'palette.open': 'Search and commands',
  'palette.title': 'Command palette',
  'palette.placeholder': 'Type a command or a view',
  'palette.empty': 'No command matches. Try another word.',
  'palette.views': 'Views',
  'palette.actions': 'Actions',
  'toast.label': 'Messages',
  'shortcuts.title': 'Keyboard shortcuts',
  'shortcuts.singleKeys': 'Use single-key shortcuts',
  'shortcuts.singleKeysHint': 'Turn this off if they clash with your screen reader or dictation.',
  'shortcuts.general': 'General',
  'shortcuts.views': 'Go to a view',
  'state.noReport': 'No report loaded',
  'state.noReportText':
    'This page shows the results of an Akshar run. Run Akshar on your app, then build the report:',
  'state.notFound': 'This view does not exist',
  'state.notFoundText': 'The link may come from a newer version of Akshar.',
  'state.toWall': 'Go to the wall',
} as const satisfies Record<string, Message>;

/** A plain string, or one string per plural form chosen by the parameter `n`. */
export type Message = string | { one: string; other: string };
export type MessageKey = keyof typeof en;
export type Catalog = Record<MessageKey, Message>;
