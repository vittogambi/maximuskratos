'use client';

import { Menu } from '@base-ui/react/menu';
import { LogOut, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { useBottomSheetPortal } from '@/components/ui/bottom-sheet-portal';
import { useSurfaceContainer } from '@/components/ui/surface';
import menuStyles from '@/components/ui/ActionMenu.module.css';
import topBarStyles from './AppTopBar.module.css';

type Props = {
  initial: string;
};

export function MemberAccountMenu({ initial }: Props) {
  const router = useRouter();
  const { logout } = useAuthSession();
  const sheetPortal = useBottomSheetPortal();
  const surface = useSurfaceContainer();
  const container = sheetPortal ?? surface;

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Cuenta y sesión"
        className={`mk-top-bar__avatar ${topBarStyles.avatar}`}
        nativeButton
        render={<button type="button" />}
      >
        {initial}
      </Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner className={menuStyles.positioner} side="bottom" align="end" sideOffset={8} collisionPadding={12}>
          <Menu.Popup className={menuStyles.popup}>
            <Menu.Item
              className={menuStyles.item}
              onClick={() => {
                router.push('/cuenta');
              }}
            >
              <UserRound size={18} aria-hidden="true" />
              Mi cuenta
            </Menu.Item>
            <Menu.Item
              className={`${menuStyles.item} ${menuStyles.destructive}`}
              onClick={() => {
                void logout();
              }}
            >
              <LogOut size={18} aria-hidden="true" />
              Cerrar sesión
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}