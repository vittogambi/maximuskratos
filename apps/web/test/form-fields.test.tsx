/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NumberField, TextField } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';

afterEach(() => cleanup());

describe('form fields', () => {
  it('muestra la etiqueta y marca el campo opcional sin usar el placeholder como nombre', () => {
    render(<TextField label="Nota" optional placeholder="Puedes dejarlo vacío" defaultValue="" />);
    expect(screen.getByRole('textbox', { name: /Nota/ })).toBeTruthy();
    expect(screen.getByText('Opcional')).toBeTruthy();
  });

  it('permite borrar un número durante la edición y no lo convierte en 0 antes de salir', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<NumberField label="Duración" unit="min" value={20} onCommit={onCommit} />);
    const input = screen.getByLabelText('Duración');
    await user.clear(input);
    expect(onCommit).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe('');
    await user.tab();
    expect(onCommit).toHaveBeenCalledWith(null);
  });

  it('confirma un número válido al terminar la edición', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<NumberField label="Veces" unit="veces" value={4} onCommit={onCommit} />);
    const input = screen.getByLabelText('Veces');
    await user.clear(input);
    await user.type(input, '3');
    await user.tab();
    expect(onCommit).toHaveBeenCalledWith(3);
  });

  it('muestra el error junto al campo y lo quita cuando desaparece', () => {
    const { rerender } = render(<TextField label="Nombre" error="Escribe un nombre para esta actividad" defaultValue="" />);
    expect(screen.getByRole('alert').textContent).toBe('Escribe un nombre para esta actividad');
    rerender(<TextField label="Nombre" defaultValue="Leer" />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('elige una opción corta sin cambiar el número de controles', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Frecuencia"
        value="WEEKLY"
        onChange={onChange}
        options={[
          { value: 'WEEKLY', label: 'Cada semana' },
          { value: 'ONCE', label: 'Una vez' },
        ]}
      />,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    await user.click(screen.getByRole('radio', { name: 'Una vez' }));
    expect(onChange).toHaveBeenCalledWith('ONCE');
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });
});
