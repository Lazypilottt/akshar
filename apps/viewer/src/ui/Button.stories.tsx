import type { Meta, StoryObj } from '@storybook/react-vite';
import { Download, ZoomIn } from 'lucide-react';
import { Button, IconButton } from './Button';
import { Row } from './Row';

export default { title: 'Components/Button', component: Button } satisfies Meta<typeof Button>;
type Story = StoryObj;

export const Variants: Story = {
  render: () => (
    <Row>
      <Button variant="primary">Open the finding</Button>
      <Button>Copy the selector</Button>
      <Button variant="quiet">Clear filters</Button>
    </Row>
  ),
};
export const Small: Story = {
  render: () => (
    <Row>
      <Button size="sm" variant="primary">
        Open
      </Button>
      <Button size="sm">Copy</Button>
      <Button size="sm" variant="quiet">
        Clear
      </Button>
    </Row>
  ),
};
export const WithIcon: Story = {
  render: () => (
    <Button>
      <Download />
      Download the patch
    </Button>
  ),
};
export const Disabled: Story = {
  render: () => (
    <Row>
      <Button disabled>No earlier finding</Button>
      <Button variant="primary" disabled>
        Nothing to export
      </Button>
    </Row>
  ),
};
export const Pressed: Story = {
  render: () => (
    <Row>
      <Button aria-pressed>Show overlays</Button>
      <Button aria-pressed={false}>Show overlays</Button>
    </Row>
  ),
};
export const InIndianScripts: Story = {
  render: () => (
    <Row>
      <Button lang="hi">निष्कर्ष खोलें</Button>
      <Button lang="ta">கண்டறிதலைத் திற</Button>
      <Button lang="ml">കണ്ടെത്തൽ തുറക്കുക</Button>
      <Button lang="ur" dir="rtl">
        نتیجہ کھولیں
      </Button>
    </Row>
  ),
};
export const Icon: Story = {
  render: () => (
    <Row>
      <IconButton label="Zoom in" shortcut="+">
        <ZoomIn />
      </IconButton>
      <IconButton label="Zoom in" size="sm">
        <ZoomIn />
      </IconButton>
      <IconButton label="Zoom in" variant="secondary">
        <ZoomIn />
      </IconButton>
      <IconButton label="Zoom in" disabled>
        <ZoomIn />
      </IconButton>
    </Row>
  ),
};
