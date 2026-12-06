import type { HTMLAttributes, KeyboardEvent } from 'react';

/**
 * Tıklanınca bir yere giden tablo satırı için klavye erişimi: satır odaklanabilir (tabIndex 0)
 * ve Enter ile tıklanmış gibi çalışır. `hedef` = `useSilme().hedef(...)` çıktısı (varsa onKeyDown'ı korunur).
 */
export function tiklanabilirSatir(onGit: () => void, hedef?: HTMLAttributes<HTMLElement>): HTMLAttributes<HTMLElement> {
  return {
    ...hedef,
    tabIndex: 0,
    onClick: onGit,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      hedef?.onKeyDown?.(e);
      if (e.defaultPrevented) return;
      // İçteki bağlantı/düğme kendi Enter'ını işlesin; yalnızca satırın kendisi odaktayken git.
      if (e.key === 'Enter' && e.target === e.currentTarget) {
        e.preventDefault();
        onGit();
      }
    },
  };
}
