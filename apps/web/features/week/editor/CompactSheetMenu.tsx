'use client';

import { Menu } from '@base-ui/react/menu';
import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useBottomSheetPortal } from '@/components/ui/bottom-sheet-portal';
import { useSurfaceContainer } from '@/components/ui/surface';
import styles from './CompactSheetMenu.module.css';

export type SheetMenuOption = { id: string; label: string };

export function CompactSheetMenu({
  label,
  value,
  options,
  onChange,
  className,
  placeholder,
}: {
  label: string;
  value: string;
  options: SheetMenuOption[];
  onChange: (id: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const sheetPortal = useBottomSheetPortal();
  const surface = useSurfaceContainer();
  const container = sheetPortal ?? surface;
  const current = options.find((opt) => opt.id === value)?.label ?? placeholder ?? options[0]?.label ?? '';

  return (
    <Menu.Root>
      <Menu.Trigger
        className={`${styles.trigger} ${className ?? ''}`}
        aria-label={label}
        nativeButton
        render={<button type="button" />}
      >
        <span className={styles.triggerLabel}>{current}</span>
        <ChevronDown size={16} aria-hidden="true" className={styles.triggerIcon} />
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner className={styles.positioner} side="bottom" align="start" sideOffset={6} collisionPadding={12}>
          <Menu.Popup className={styles.popup}>
            {options.map((opt) => {
              const selected = opt.id === value;
              return (
                <Menu.Item
                  key={opt.id}
                  className={styles.item}
                  onClick={() => onChange(opt.id)}
                >
                  <span className={styles.itemLabel}>{opt.label}</span>
                  {selected ? <Check size={16} aria-hidden="true" className={styles.itemCheck} /> : null}
                </Menu.Item>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function IconSheetMenu({
  label,
  value,
  options,
  onChange,
  icon,
}: {
  label: string;
  value: string;
  options: SheetMenuOption[];
  onChange: (id: string) => void;
  icon: ReactNode;
}) {
  const sheetPortal = useBottomSheetPortal();
  const surface = useSurfaceContainer();
  const container = sheetPortal ?? surface;

  return (
    <Menu.Root>
      <Menu.Trigger className={styles.iconTrigger} aria-label={label} nativeButton render={<button type="button" />}>
        {icon}
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner className={styles.positioner} side="bottom" align="end" sideOffset={6} collisionPadding={12}>
          <Menu.Popup className={styles.popup}>
            {options.map((opt) => {
              const selected = opt.id === value;
              return (
                <Menu.Item key={opt.id} className={styles.item} onClick={() => onChange(opt.id)}>
                  <span className={styles.itemLabel}>{opt.label}</span>
                  {selected ? <Check size={16} aria-hidden="true" className={styles.itemCheck} /> : null}
                </Menu.Item>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}