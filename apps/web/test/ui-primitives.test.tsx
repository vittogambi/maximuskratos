/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextField } from '@/components/ui/Field';

afterEach(() => cleanup());

function Toggle() {
  const [on, setOn] = useState(false);
  return <CheckboxField checked={on} onCheckedChange={setOn} label="Quiero activar este plan." />;
}

function Pick() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <ChoiceGroup aria-label="Modo" value={value} onValueChange={setValue}>
      <ChoiceOption value="RESULT" title="Definir un resultado" />
      <ChoiceOption value="EXPLORATION" title="Probar y aprender" />
    </ChoiceGroup>
  );
}

describe('form primitives', () => {
  it('toggles the checkbox row by click and space; its text is the name', async () => {
    const user = userEvent.setup();
    render(<Toggle />);
    const box = screen.getByRole('checkbox', { name: 'Quiero activar este plan.' });
    await user.click(screen.getByText('Quiero activar este plan.'));
    expect(box.getAttribute('aria-checked')).toBe('true');
    await user.keyboard(' ');
    expect(box.getAttribute('aria-checked')).toBe('false');
  });

  it('selects a choice by click', async () => {
    const user = userEvent.setup();
    render(<Pick />);
    await user.click(screen.getByRole('radio', { name: 'Probar y aprender' }));
    expect(screen.getByRole('radio', { name: 'Probar y aprender' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Definir un resultado' }).getAttribute('aria-checked')).toBe('false');
  });

  it('links hint and error to the input and marks it invalid', () => {
    render(<TextField label="Correo" hint="El de tu cuenta." error="Falta el correo." />);
    const input = screen.getByLabelText('Correo');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = input.getAttribute('aria-describedby') ?? '';
    expect(described.split(' ').map((id) => document.getElementById(id)?.textContent)).toEqual(['El de tu cuenta.', 'Falta el correo.']);
    expect(screen.getByRole('alert').textContent).toBe('Falta el correo.');
  });
});
