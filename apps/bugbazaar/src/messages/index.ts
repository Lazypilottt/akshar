type Messages = Record<string, string>;

const files = import.meta.glob<Messages>(['./*.json', '!./reviews.json'], {
  eager: true,
  import: 'default',
});

export const MESSAGES: Record<string, Messages> = Object.fromEntries(
  Object.entries(files).map(([path, messages]) => [path.slice(2, -5), messages]),
);
