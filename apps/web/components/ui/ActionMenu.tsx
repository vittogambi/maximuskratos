'use client';

import { Menu } from '@base-ui/react/menu';
import { MoreVertical } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { cn } from '@/lib/utils/cn';
import { buttonClassName } from './Button';
import { useBottomSheetPortal } from './bottom-sheet-portal';
import { useSurfaceContainer } from './surface';
import styles from './ActionMenu.module.css';

export type ActionMenuItem = {
  label: string;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
};

type Props = {
  /** Accessible name of the 44 px trigger, for example «Opciones del borrador X». */
  label: string;
  items: ActionMenuItem[];
  triggerRef?: Ref<HTMLButtonElement>;
  triggerClassName?: string;
};

/**
 * Row options. The popup is portaled into the active shell, so a parent with
 * `overflow: hidden` cannot clip it. Escape and a tap outside close it; focus returns to the trigger.
 */
export function ActionMenu({ label, items, triggerRef, triggerClassName }: Props) {
  const sheetPortal = useBottomSheetPortal();
  const surface = useSurfaceContainer();
  const container = sheetPortal ?? surface;
  return (
    <Menu.Root>
      <Menu.Trigger
        ref={triggerRef}
        aria-label={label}
        className={buttonClassName({ variant: 'icon', className: triggerClassName })}
        nativeButton
        render={<button type="button" />}
      >
        <MoreVertical size={20} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner className={styles.positioner} side="bottom" align="end" sideOffset={6} collisionPadding={12}>
          <Menu.Popup className={styles.popup}>
            {items.map((item) => (
              <Menu.Item
                key={item.label}
                className={cn(styles.item, item.destructive && styles.destructive)}
                disabled={item.disabled}
                onClick={item.onSelect}
              >
                {item.icon}
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
