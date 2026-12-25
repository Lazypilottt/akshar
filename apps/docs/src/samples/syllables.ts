import { graphemes, syllables } from '@akshar/script';

const parts = (text: string) => syllables(text).map((syllable) => syllable.text);

console.log(parts('क्षत्रिय'));
console.log(parts('நன்றி'));
console.log(parts('విద్యార్థి'));

// A browser takes this Kannada syllable for three.
console.log(parts('ಸ್ತ್ರೀ'));
console.log(graphemes('ಸ್ತ್ರೀ').map((part) => part.text));

// Each part says where it stands in the text.
console.log(syllables('हिन्दी')[1]);
