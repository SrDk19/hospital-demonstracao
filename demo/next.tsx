import { useSyncExternalStore, type AnchorHTMLAttributes } from "react";

/** Substitui a navegação do Next.js pelo endereço depois do "#", que funciona num arquivo aberto do disco. */
const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const read = () => window.location.hash.slice(1).split("?")[0] || "/";

export const usePathname = () => useSyncExternalStore(subscribe, read);

export const demoRouter = {
  push: (path: string) => { window.location.hash = path; },
  replace: (path: string) => window.location.replace(`#${path}`),
};
export const useRouter = () => demoRouter;

/** O link de ativação leva o código depois de "?". */
export const demoToken = () => window.location.hash.split("?")[1] ?? "";

export default function Link({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={`#${href}`} {...props} />;
}
