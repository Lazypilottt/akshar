import { Check } from 'lucide-react';
import { DropdownMenu as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './Menu.module.css';

export interface MenuChoice {
  value: string;
  label: ReactNode;
}

/** A menu with one choice that is on, behind a button. It stays in the landmark of its button. */
export function ChoiceMenu({
  trigger,
  label,
  value,
  choices,
  onChange,
  defaultOpen,
}: {
  trigger: ReactNode;
  label: string;
  value: string;
  choices: MenuChoice[];
  onChange: (value: string) => void;
  defaultOpen?: boolean;
}) {
  return (
    // Modal would hide the page from screen readers, with the button that has the focus next.
    <Radix.Root defaultOpen={defaultOpen} modal={false}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Content
        className={styles.menu}
        aria-label={label}
        align="end"
        sideOffset={6}
        collisionPadding={12}
        loop
      >
        <Radix.RadioGroup value={value} onValueChange={onChange}>
          {choices.map((choice) => (
            <Radix.RadioItem key={choice.value} value={choice.value} className={styles.item}>
              <Radix.ItemIndicator className={styles.check}>
                <Check />
              </Radix.ItemIndicator>
              {choice.label}
            </Radix.RadioItem>
          ))}
        </Radix.RadioGroup>
      </Radix.Content>
    </Radix.Root>
  );
}
