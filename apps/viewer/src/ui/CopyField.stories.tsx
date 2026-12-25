import type { Meta, StoryObj } from '@storybook/react-vite';
import { CopyField } from './CopyField';
import { Row } from './Row';

export default { title: 'Components/CopyField', component: CopyField } satisfies Meta<
  typeof CopyField
>;

export const PlainAndLink: StoryObj = {
  render: () => (
    <Row column>
      <CopyField text='[data-i18n="cart.savings"]' label="Copy the selector" copied="Copied" />
      <CopyField
        text="src/screens/Buy.tsx:130"
        href="https://example.org/src/screens/Buy.tsx#L130"
        label="Copy the place in the code"
        copied="Copied"
      />
    </Row>
  ),
};
