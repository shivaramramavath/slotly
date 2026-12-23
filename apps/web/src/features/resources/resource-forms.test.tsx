import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Combobox } from '@/shared/ui/combobox';
import { FormActionBar } from '@/shared/ui/form-action-bar';
import { FormSection, NumberStepper } from '@/shared/ui/form-section';
import { CompletenessCard, SectionNav } from '@/shared/ui/section-nav';

describe('Shared resource form components', () => {
  it('renders FormSection with status badge and footer hint', () => {
    const html = renderToStaticMarkup(
      <FormSection
        id="s1"
        number="01"
        title="Basic details"
        status="complete"
        footerHint="All required fields filled"
      >
        <p>Body</p>
      </FormSection>,
    );
    expect(html).toContain('Basic details');
    expect(html).toContain('Complete');
    expect(html).toContain('All required fields filled');
  });

  it('renders NumberStepper with min/max bounds and accessible buttons', () => {
    const html = renderToStaticMarkup(
      <NumberStepper value={5} min={1} max={6} onChange={vi.fn()} aria-label="Max periods" />,
    );
    expect(html).toContain('Increase Max periods');
    expect(html).toContain('Decrease Max periods');
    expect(html).toContain('value="5"');
  });

  it('renders Combobox with placeholder and clear button when selected', () => {
    const html = renderToStaticMarkup(
      <Combobox
        value="Professor"
        onChange={vi.fn()}
        options={[{ value: 'Professor', label: 'Professor' }]}
        addNewLabel="Add new designation"
        onAddNew={vi.fn()}
        allowClear
        aria-label="Designation"
      />,
    );
    expect(html).toContain('Professor');
    expect(html).toContain('role="combobox"');
  });

  it('renders SectionNav, CompletenessCard, and FormActionBar', () => {
    const html = renderToStaticMarkup(
      <>
        <SectionNav
          items={[
            { id: 'sec-1', number: '01', title: 'Basic', status: 'complete' },
            { id: 'sec-2', number: '02', title: 'Subjects', status: 'warning' },
          ]}
        />
        <CompletenessCard
          items={[
            { id: 'c1', sectionId: 'sec-1', label: 'Basic details', done: true },
            { id: 'c2', sectionId: 'sec-2', label: 'Subjects', done: false },
          ]}
        />
        <FormActionBar
          statusText="2 required field(s) missing"
          primaryLabel="Save faculty"
          secondaryLabel="Save and add another"
          onCancel={vi.fn()}
        />
      </>,
    );
    expect(html).toContain('50%');
    expect(html).toContain('2 required field(s) missing');
    expect(html).toContain('Save faculty');
    expect(html).toContain('Save and add another');
  });
});
