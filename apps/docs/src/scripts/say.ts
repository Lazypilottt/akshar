const place = document.getElementById('status')!;

/** Tells screen readers what happened. */
export const say = (text: string) => {
  place.textContent = text;
};
